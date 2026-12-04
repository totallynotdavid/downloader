import { http_post } from "../http.ts";
import { NetworkError, ParseError } from "../errors.ts";
import type { ListPostsOptions, Post, PostPage } from "../types.ts";
import {
  fetch_page,
  story_caption,
  story_media,
  story_time,
  USER_AGENT,
  type Media,
  type Story,
} from "./facebook.ts";

const ORIGIN = "https://www.facebook.com";
const HANDLE_REGEX = /^[A-Za-z0-9.]{1,80}$/;
const CURSOR_REGEX = /^(\d+):(.+)$/;

// The server returns at most 3 stories per request whatever count asks for,
// so one call to listFacebookPosts spends up to this many requests.
const REQUESTS_PER_PAGE = 4;
const STORIES_PER_REQUEST = 3;

// ProfileCometTimelineFeedRefetchQuery answers without cookies, lsd or
// fb_dtsg. Relay rejects the request unless every provider below is set.
const TIMELINE_DOC_ID = "28713527268321360";
const RELAY_PROVIDERS: Record<string, boolean | string | number> = {
  __relay_internal__pv__GHLShouldChangeAdIdFieldNamerelayprovider: true,
  __relay_internal__pv__GHLShouldChangeSponsoredDataFieldNamerelayprovider: true,
  __relay_internal__pv__CometFeedStory_enable_reactor_facepilerelayprovider: false,
  __relay_internal__pv__CometFeedStory_enable_social_bubblesrelayprovider: false,
  __relay_internal__pv__CometFeedStory_enable_post_permalink_white_space_clickrelayprovider: false,
  __relay_internal__pv__CometUFICommentActionLinksRewriteEnabledrelayprovider: false,
  __relay_internal__pv__IsWorkUserrelayprovider: false,
  __relay_internal__pv__CometUFICommentAvatarStickerAnimatedImagerelayprovider: false,
  __relay_internal__pv__CometUFICommentActionLinkStableIDsrelayprovider: false,
  __relay_internal__pv__ShowWorkplaceAgentAttributionrelayprovider: false,
  __relay_internal__pv__TestPilotShouldIncludeDemoAdUseCaserelayprovider: false,
  __relay_internal__pv__FBReels_deprecate_short_form_video_context_gkrelayprovider: true,
  __relay_internal__pv__CometUFI_dedicated_comment_routable_dialog_gkrelayprovider: true,
  __relay_internal__pv__FBReels_enable_view_dubbed_audio_type_gkrelayprovider: true,
  __relay_internal__pv__CometFeedShareMedia_shouldPrefetchShareImagerelayprovider: true,
  __relay_internal__pv__CometImmersivePhotoCanUserDisable3DMotionrelayprovider: false,
  __relay_internal__pv__WorkCometIsEmployeeGKProviderrelayprovider: false,
  __relay_internal__pv__IsMergQAPollsrelayprovider: false,
  __relay_internal__pv__FBReelsMediaFooter_comet_enable_reels_ads_gkrelayprovider: true,
  __relay_internal__pv__CometUFIReactionsEnableShortNamerelayprovider: false,
  __relay_internal__pv__CometUFICommentAutoTranslationTyperelayprovider:
    "AUTO_TRANSLATE",
  __relay_internal__pv__GeminiUFISaveToKnowledgeHubGKrelayprovider: false,
  __relay_internal__pv__CometUFIShareActionMigrationrelayprovider: true,
  __relay_internal__pv__CometUFISingleLineUFIrelayprovider: true,
  __relay_internal__pv__relay_provider_comet_ufi_ssr_seo_deferrelayprovider: true,
  __relay_internal__pv__FBReelsIFUTileContent_reelsIFUPlayOnHoverrelayprovider: true,
  __relay_internal__pv__GroupsCometGYSJFeedItemHeightrelayprovider: 206,
  __relay_internal__pv__StoriesShouldEnablePhotosensitiveContentWarningrelayprovider: true,
  __relay_internal__pv__ShouldEnableBakedInTextStoriesrelayprovider: false,
  __relay_internal__pv__StoriesShouldIncludeFbNotesrelayprovider: true,
};

type PageInfo = { has_next_page?: boolean; end_cursor?: string | null };

type Timeline = { stories: Story[]; page_info: PageInfo | undefined };

// An account is a page name, a numeric ID, or a profile URL such as
// facebook.com/<name>/videos or facebook.com/profile.php?id=<id>.
export function facebook_account(input: string): string {
  let account = input;
  if (/^(https?:\/\/)?([a-z0-9-]+\.)?(facebook|fb)\.com\//i.test(input)) {
    const url = new URL(/^https?:/i.test(input) ? input : `https://${input}`);
    const segments = url.pathname.split("/").filter(Boolean);
    account =
      segments[0] === "profile.php"
        ? (url.searchParams.get("id") ?? "")
        : segments[0] === "people"
          ? (segments[2] ?? "")
          : (segments[0] ?? "");
  }
  if (!HANDLE_REGEX.test(account)) {
    throw new ParseError("Invalid Facebook account", "facebook");
  }
  return account;
}

function profile_url(account: string): string {
  return /^\d+$/.test(account)
    ? `${ORIGIN}/profile.php?id=${account}`
    : `${ORIGIN}/${account}`;
}

// A page served by name runs its timeline under its owner's user ID, which
// the profile page names. A page's own ID is a different number.
async function user_id(
  account: string,
  options: ListPostsOptions,
): Promise<string> {
  const html = await (await fetch_page(profile_url(account), options)).text();
  const id = html.match(/"userID":"(\d+)"/)?.[1];
  if (id && id !== "0") return id;
  if (html.includes('id="login_form"')) {
    throw new NetworkError(
      `Facebook shows ${account} only to signed-in users`,
      401,
    );
  }
  throw new NetworkError(`Facebook account not found: ${account}`, 404);
}

// The reply streams one JSON document per line. The first holds the first
// story, each "$stream$" line one more, and the last line the page info.
// Deferred lines patch fields deeper in a story and are not needed.
function parse_timeline(text: string): Timeline {
  const stories: Story[] = [];
  let page_info: PageInfo | undefined;
  for (const line of text.replace(/^for \(;;\);/, "").split("\n")) {
    if (!line.trim()) continue;
    const chunk = JSON.parse(line) as {
      data?: {
        node?: {
          timeline_list_feed_units?: { edges?: Array<{ node?: Story }> };
        } | null;
        page_info?: PageInfo;
      } & { node?: Story };
      path?: Array<string | number>;
      errors?: Array<{ message?: string }>;
    };
    if (chunk.errors?.length && !chunk.data) {
      throw new ParseError(
        chunk.errors[0]?.message ?? "Timeline request failed",
        "facebook",
      );
    }
    const feed = chunk.data?.node?.timeline_list_feed_units;
    if (!chunk.path && feed) {
      for (const edge of feed.edges ?? [])
        if (edge.node) stories.push(edge.node);
    } else if (chunk.path?.length === 4 && chunk.data?.node) {
      stories.push(chunk.data.node);
    } else if (chunk.data?.page_info) {
      page_info = chunk.data.page_info;
    }
  }
  return { stories, page_info };
}

async function timeline(
  id: string,
  cursor: string | null,
  options: ListPostsOptions,
): Promise<Timeline> {
  const variables = {
    afterTime: null,
    beforeTime: null,
    count: STORIES_PER_REQUEST,
    cursor,
    feedLocation: "TIMELINE",
    feedbackSource: 0,
    focusCommentID: null,
    memorializedSplitTimeFilter: null,
    omitPinnedPost: true,
    postedBy: null,
    privacy: null,
    privacySelectorRenderLocation: "COMET_STREAM",
    referringStoryRenderLocation: null,
    renderLocation: "timeline",
    run_with_continuation_key: true,
    scale: 1,
    stream_count: 1,
    taggedInOnly: null,
    trackingCode: null,
    useDefaultActor: false,
    id,
    ...RELAY_PROVIDERS,
  };
  const body = new URLSearchParams({
    av: "0",
    __a: "1",
    doc_id: TIMELINE_DOC_ID,
    variables: JSON.stringify(variables),
    server_timestamps: "true",
  });
  const res = await http_post(`${ORIGIN}/api/graphql/`, body, {
    ...options,
    headers: {
      "User-Agent": USER_AGENT,
      Accept: "*/*",
      "Accept-Language": "en-US,en;q=0.9",
      Origin: ORIGIN,
      "Sec-Fetch-Dest": "empty",
      "Sec-Fetch-Mode": "cors",
      "Sec-Fetch-Site": "same-origin",
      ...options.headers,
    },
  });
  return parse_timeline(await res.text());
}

function media_url(media: Media): string | undefined {
  if (!media.id) return undefined;
  if (media.__typename === "Photo") {
    return `${ORIGIN}/photo/?fbid=${media.id}`;
  }
  if (media.__typename === "Video") return `${ORIGIN}/watch/?v=${media.id}`;
  return undefined;
}

function thumbnail(media: Media): string {
  return (
    media.photo_image?.uri ??
    media.image?.uri ??
    media.thumbnailImage?.uri ??
    media.preferred_thumbnail?.image?.uri ??
    ""
  );
}

// A carousel links to its post, whose page names every item. A single photo
// or video links to its own page, a fraction of the post page's size.
function to_post(story: Story, author: string): Post | undefined {
  const media = story_media(story);
  const first = media[0];
  const url =
    media.length > 1 ? story.permalink_url : first && media_url(first);
  if (!story.post_id || !first || !url) return undefined;
  const post: Post = {
    shortcode: story.post_id,
    url,
    author: story.actors?.[0]?.name || author,
    type:
      media.length > 1
        ? "carousel"
        : first.__typename === "Video"
          ? "video"
          : "image",
    thumbnail: thumbnail(first),
  };
  const caption = story_caption(story);
  if (caption) post.caption = caption;
  const time = story_time(story);
  if (time) post.timestamp = time;
  return post;
}

// Lists a Facebook page's or profile's public posts, newest first. Posts
// without a photo or video of their own, such as shares and text, are left
// out. The cursor carries the timeline's user ID, so later pages skip the
// profile lookup.
export async function listFacebookPosts(
  account: string,
  options: ListPostsOptions = {},
): Promise<PostPage> {
  const name = facebook_account(account);
  let id: string;
  let cursor: string | null = null;
  if (options.cursor) {
    const match = options.cursor.match(CURSOR_REGEX);
    if (!match?.[1] || !match[2]) {
      throw new ParseError("Invalid cursor", "facebook");
    }
    [id, cursor] = [match[1], match[2]];
  } else {
    id = await user_id(name, options);
  }

  const posts: Post[] = [];
  let more = true;
  for (let i = 0; i < REQUESTS_PER_PAGE && more; i++) {
    const { stories, page_info } = await timeline(id, cursor, options);
    if (!page_info) {
      throw new ParseError("Unexpected timeline response shape", "facebook");
    }
    for (const story of stories) {
      const post = to_post(story, name);
      if (post) posts.push(post);
    }
    cursor = page_info.end_cursor ?? null;
    more = Boolean(page_info.has_next_page && cursor);
  }
  const page: PostPage = { posts };
  if (more && cursor) page.cursor = `${id}:${cursor}`;
  return page;
}
