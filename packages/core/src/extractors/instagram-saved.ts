import { BlockedError, NetworkError, ParseError } from "../errors.ts";
import type { ListPostsOptions, PostPage } from "../types.ts";
import { type MediaNode, media_items, node_result } from "./instagram.ts";
import { set_detail, to_post, USERNAME_REGEX } from "./instagram-posts.ts";
import {
  has_session,
  session_get,
  session_headers,
  session_tokens,
} from "./instagram-session.ts";

const ORIGIN = "https://www.instagram.com";

type SavedFeed = {
  items?: Array<{ media?: MediaNode }>;
  more_available?: boolean;
  next_max_id?: string | null;
};

// The saved feed always belongs to the session's account, whatever username
// the URL names, so the first page checks that the two match.
async function check_owner(
  handle: string,
  options: ListPostsOptions,
): Promise<void> {
  const { viewer } = await session_tokens(options);
  if (viewer.username.toLowerCase() !== handle.toLowerCase()) {
    throw new NetworkError(
      `Saved posts of @${handle} are visible only to that account; the session is @${viewer.username}`,
      401,
    );
  }
}

export type SavedOptions = ListPostsOptions & {
  // A named collection's ID, the number that ends its URL.
  collection?: string;
};

// Lists the posts an account saved, or one of its named collections. Only the
// account itself can see them, so this needs its session. Feed items carry
// full media, so every post comes resolved and detail costs no extra request.
// An item without media is left for resolve. The cursor is the feed's own
// max_id.
export async function listInstagramSaved(
  username: string,
  options: SavedOptions = {},
): Promise<PostPage> {
  const handle = username.replace(/^@/, "");
  if (!USERNAME_REGEX.test(handle)) {
    throw new ParseError("Invalid username", "instagram");
  }
  if (options.collection !== undefined && !/^\d+$/.test(options.collection)) {
    throw new ParseError("Invalid collection", "instagram");
  }
  if (!has_session(options)) {
    throw new BlockedError("Saved posts need an Instagram session", 401);
  }
  if (!options.cursor) await check_owner(handle, options);

  const feed_path = options.collection
    ? `/api/v1/feed/collection/${options.collection}/posts/`
    : "/api/v1/feed/saved/posts/";
  const query = options.cursor
    ? `?max_id=${encodeURIComponent(options.cursor)}`
    : "";
  const res = await session_get(`${ORIGIN}${feed_path}${query}`, {
    ...options,
    headers: session_headers(options, `${ORIGIN}/${handle}/saved/all-posts/`),
  });
  const feed = (await res.json().catch(() => null)) as SavedFeed | null;
  if (!feed?.items) {
    throw new ParseError("Unexpected saved posts response shape", "instagram");
  }

  const nodes = feed.items
    .map((item) => item.media)
    .filter((node): node is MediaNode => Boolean(node));
  const posts = nodes.map((node) => {
    const post = to_post(node);
    if (media_items(node, post.shortcode).length) {
      post.resolved = node_result(node, post.shortcode);
    }
    if (options.detail) set_detail(post, node);
    return post;
  });

  const page: PostPage = { posts };
  if (feed.more_available && feed.next_max_id) page.cursor = feed.next_max_id;
  return page;
}
