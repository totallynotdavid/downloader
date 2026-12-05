import { NetworkError, ParseError } from "../errors.ts";
import type { ListPostsOptions, Post, PostPage } from "../types.ts";
import { fetch_media_node, type MediaNode, media_items } from "./instagram.ts";
import { graphql, QUERIES, RELAY_PROVIDERS } from "./instagram-graphql.ts";
import {
  has_session,
  session_auth,
  session_tokens,
} from "./instagram-session.ts";

export const USERNAME_REGEX: RegExp = /^[A-Za-z0-9._]{1,30}$/;
const PAGE_SIZE = 12;
const DETAIL_CONCURRENCY = 4;
// Marks a cursor from the signed-in timeline, which pages by username.
const SESSION_CURSOR = "session";

type Connection = {
  edges?: Array<{ node: MediaNode }>;
  page_info?: { has_next_page?: boolean; end_cursor?: string | null };
};

type Page = { connection: Connection | null | undefined; key: string };

// The cursor carries the account ID so logged-out page requests can use the
// connection API. A signed-in cursor carries SESSION_CURSOR instead.
function encode_cursor(key: string, after: string): string {
  return `${key}:${after}`;
}

function decode_cursor(cursor: string): { key: string; after: string } {
  const split = cursor.indexOf(":");
  const key = cursor.slice(0, split);
  const after = cursor.slice(split + 1);
  if (split < 1 || !after || !(key === SESSION_CURSOR || /^\d+$/.test(key))) {
    throw new ParseError("Invalid cursor", "instagram");
  }
  return { key, after };
}

export function to_post(node: MediaNode): Post {
  const author = node.user?.username;
  const thumbnail =
    node.display_uri ?? node.image_versions2?.candidates?.[0]?.url;
  if (!node.code || !author || !thumbnail) {
    throw new ParseError("Post is missing required fields", "instagram");
  }
  const type =
    node.media_type === 8
      ? "carousel"
      : node.media_type === 2
        ? "video"
        : "image";
  const path = node.product_type === "clips" ? "reel" : "p";
  const post: Post = {
    shortcode: node.code,
    url: `https://www.instagram.com/${path}/${node.code}/`,
    author,
    type,
    thumbnail,
  };
  if (node.caption?.text) post.caption = node.caption.text;
  if (node.like_count !== undefined) post.likes = node.like_count;
  if (node.comment_count !== undefined) post.comments = node.comment_count;
  if (node.play_count !== undefined) post.views = node.play_count;
  return post;
}

export function set_detail(post: Post, node: MediaNode): void {
  post.media = media_items(node, post.shortcode);
  if (node.taken_at) post.timestamp = node.taken_at;
}

async function add_detail(
  posts: Post[],
  options: ListPostsOptions,
): Promise<void> {
  for (let i = 0; i < posts.length; i += DETAIL_CONCURRENCY) {
    await Promise.all(
      posts.slice(i, i + DETAIL_CONCURRENCY).map(async (post) => {
        set_detail(post, await fetch_media_node(post.shortcode, options));
      }),
    );
  }
}

async function logged_out_page(
  handle: string,
  after: { key: string; after: string } | undefined,
  options: ListPostsOptions,
): Promise<Page> {
  if (after) {
    const data = await graphql(
      QUERIES.profile_posts_page,
      { after: after.after, first: PAGE_SIZE, id: after.key },
      options,
    );
    const node = data["node"] as {
      polaris_ordered_timeline_connection?: Connection;
    } | null;
    return {
      connection: node?.polaris_ordered_timeline_connection,
      key: after.key,
    };
  }
  const data = await graphql(
    QUERIES.profile_posts,
    { first: PAGE_SIZE, username: handle },
    options,
  );
  const user = data["xig_user_by_username"] as
    | { id?: string; polaris_ordered_timeline_connection?: Connection }
    | null
    | undefined;
  if (!user) {
    throw new NetworkError(`Instagram account not found: ${handle}`, 404);
  }
  return {
    connection: user.polaris_ordered_timeline_connection,
    key: user.id ?? "",
  };
}

// Signed-in timeline nodes already carry full media, so detail costs no
// extra request.
async function session_page(
  handle: string,
  after: string | undefined,
  options: ListPostsOptions,
): Promise<Page> {
  const tokens = await session_tokens(options);
  const auth = session_auth(
    tokens,
    options,
    `https://www.instagram.com/${handle}/`,
  );
  const data_filter = {
    count: PAGE_SIZE,
    include_reel_media_seen_timestamp: true,
    include_relationship_info: true,
    latest_besties_reel_media: true,
    latest_reel_media: true,
  };
  const data = after
    ? await graphql(
        QUERIES.viewer_profile_posts_page,
        {
          after,
          before: null,
          data: data_filter,
          first: PAGE_SIZE,
          include_multi_captions: true,
          last: null,
          pass_product_tag_indicator_enabled: false,
          username: handle,
          ...RELAY_PROVIDERS,
        },
        options,
        auth,
      )
    : await graphql(
        QUERIES.viewer_profile_posts,
        { data: data_filter, username: handle, ...RELAY_PROVIDERS },
        options,
        auth,
      );
  const connection = data[
    "xdt_api__v1__feed__user_timeline_graphql_connection"
  ] as Connection | null | undefined;
  if (connection === null) {
    throw new NetworkError(`Instagram account not found: ${handle}`, 404);
  }
  return { connection, key: SESSION_CURSOR };
}

export async function listInstagramPosts(
  username: string,
  options: ListPostsOptions = {},
): Promise<PostPage> {
  const handle = username.replace(/^@/, "");
  if (!USERNAME_REGEX.test(handle)) {
    throw new ParseError("Invalid username", "instagram");
  }
  const cursor = options.cursor ? decode_cursor(options.cursor) : undefined;
  const signed_in = has_session(options);
  if (cursor && signed_in !== (cursor.key === SESSION_CURSOR)) {
    throw new ParseError(
      "Cursor came from a different session mode",
      "instagram",
    );
  }

  const { connection, key } = signed_in
    ? await session_page(handle, cursor?.after, options)
    : await logged_out_page(handle, cursor, options);
  if (!connection?.edges || !key) {
    throw new ParseError("Unexpected account response shape", "instagram");
  }

  const nodes = connection.edges.map((edge) => edge.node);
  const posts = nodes.map(to_post);
  if (options.detail && signed_in) {
    for (const [i, post] of posts.entries()) {
      set_detail(post, nodes[i] as MediaNode);
    }
  } else if (options.detail) {
    await add_detail(posts, options);
  }

  const page: PostPage = { posts };
  const end_cursor = connection.page_info?.end_cursor;
  if (connection.page_info?.has_next_page && end_cursor) {
    page.cursor = encode_cursor(key, end_cursor);
  }
  return page;
}
