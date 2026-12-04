import { http_get } from "../http.ts";
import { NetworkError, ParseError } from "../errors.ts";
import type { MediaItem, MediaResult, ResolveOptions } from "../types.ts";

export const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const ORIGIN = "https://www.facebook.com";

type Uri = { uri?: string };

export type Media = {
  __typename?: string;
  id?: string;
  viewer_image?: Uri;
  photo_image?: Uri;
  image?: Uri;
  thumbnailImage?: Uri;
  preferred_thumbnail?: { image?: Uri };
};

export type Attachment = {
  styles?: {
    attachment?: {
      media?: Media | null;
      mediaset_token?: string;
      all_subattachments?: {
        count?: number;
        nodes?: Array<{ media?: Media | null }>;
      };
    };
  };
};

// One shape serves a timeline story and the story a permalink page focuses.
export type Story = {
  post_id?: string;
  permalink_url?: string;
  creation_time?: number;
  actors?: Array<{ name?: string }>;
  attachments?: Attachment[];
  comet_sections?: {
    content?: { story?: { message?: { text?: string } | null } };
    context_layout?: {
      story?: {
        comet_sections?: {
          metadata?: Array<{ story?: { creation_time?: number } }>;
        };
      };
    };
  };
};

export function story_caption(story: Story): string {
  return story.comet_sections?.content?.story?.message?.text ?? "";
}

export function story_time(story: Story): number | undefined {
  return (
    story.comet_sections?.context_layout?.story?.comet_sections?.metadata?.[0]
      ?.story?.creation_time ?? story.creation_time
  );
}

// A story's media: the carousel's photos and videos, or its single item.
export function story_media(story: Story): Media[] {
  const attachment = story.attachments?.[0]?.styles?.attachment;
  const subs = attachment?.all_subattachments?.nodes;
  const media = subs ? subs.map((node) => node.media) : [attachment?.media];
  return media.filter((item): item is Media => Boolean(item?.id));
}

// Reads the JSON string value of the first "key":"..." in the page. JSON.parse
// undoes the \/ and \uXXXX escapes the page uses, so a signed URL keeps every
// byte of its query.
function json_string(html: string, key: string): string {
  const match = html.match(new RegExp(`"${key}":("(?:[^"\\\\]|\\\\.)*")`));
  if (!match?.[1]) return "";
  const value: unknown = JSON.parse(match[1]);
  return typeof value === "string" ? value : "";
}

function actor_name(html: string, owner: string): string {
  const match = html.match(
    new RegExp(
      `"${owner}":\\[?\\{"__typename":"User","name":("(?:[^"\\\\]|\\\\.)*")`,
    ),
  );
  return match?.[1] ? (JSON.parse(match[1]) as string) : "";
}

// Depth-first search of parsed page data for the first object `pick` accepts.
function find<T>(
  value: unknown,
  pick: (node: Record<string, unknown>) => T | undefined,
): T | undefined {
  if (!value || typeof value !== "object") return undefined;
  const found = pick(value as Record<string, unknown>);
  if (found !== undefined) return found;
  for (const child of Object.values(value)) {
    const result = find(child, pick);
    if (result !== undefined) return result;
  }
  return undefined;
}

// Searches the page's JSON script blocks that contain `needle`.
function find_in_page<T>(
  html: string,
  needle: string,
  pick: (node: Record<string, unknown>) => T | undefined,
): T | undefined {
  for (const match of html.matchAll(
    /<script type="application\/json"[^>]*>(.*?)<\/script>/gs,
  )) {
    if (!match[1]?.includes(needle)) continue;
    const found = find(JSON.parse(match[1]) as unknown, pick);
    if (found !== undefined) return found;
  }
  return undefined;
}

export function fetch_page(
  url: string,
  options: ResolveOptions,
): Promise<Response> {
  return http_get(url, {
    ...options,
    headers: {
      "User-Agent": USER_AGENT,
      Accept:
        "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9",
      "Sec-Fetch-Dest": "document",
      "Sec-Fetch-Mode": "navigate",
      "Sec-Fetch-Site": "none",
      ...options.headers,
    },
  });
}

async function page_html(
  url: string,
  options: ResolveOptions,
): Promise<string> {
  return (await fetch_page(url, options)).text();
}

// The progressive MP4 carries video and sound in one file; the DASH streams on
// the same page are split and would need a merge.
function video_result(html: string, url: string): MediaResult {
  const id = json_string(html, "video_id") || Date.now();
  return {
    urls: [{ type: "video", url, filename: `fb-${id}.mp4` }],
    headers: { "User-Agent": USER_AGENT },
    meta: {
      title: "Facebook Video",
      author: actor_name(html, "actors") || "Unknown",
      platform: "facebook",
    },
  };
}

function photo_result(html: string, url: string): MediaResult {
  const id = html.match(/"__isNode":"Photo","id":"(\d+)"/)?.[1] || Date.now();
  return {
    urls: [{ type: "image", url, filename: `fb-${id}.jpg` }],
    headers: { "User-Agent": USER_AGENT },
    meta: {
      title: "Facebook Photo",
      author: actor_name(html, "owner") || "Unknown",
      platform: "facebook",
    },
  };
}

// A video, photo or share page names its own media first.
function page_result(html: string): MediaResult {
  const video =
    json_string(html, "browser_native_hd_url") ||
    json_string(html, "browser_native_sd_url");
  if (video) return video_result(html, video);

  const photo = html.match(/,"image":\{"uri":("(?:[^"\\]|\\.)*")/)?.[1];
  if (photo) return photo_result(html, JSON.parse(photo) as string);

  // Facebook answers share links and private posts with a login page.
  if (html.includes('id="login_form"')) {
    throw new NetworkError(
      "Facebook shows this link only to signed-in users. Open it in a browser and pass the address it lands on.",
      401,
    );
  }
  if (html.includes(`"title":"This content isn't available right now"`)) {
    throw new NetworkError(
      "The Facebook post was deleted or is not public",
      404,
    );
  }
  throw new ParseError("No video or photo found on the page", "facebook");
}

async function linked_item(
  media: Media,
  options: ResolveOptions,
): Promise<MediaItem> {
  const url =
    media.__typename === "Video"
      ? `${ORIGIN}/watch/?v=${media.id}`
      : `${ORIGIN}/photo/?fbid=${media.id}`;
  const item = page_result(await page_html(url, options)).urls[0];
  if (!item)
    throw new ParseError("No video or photo found on the page", "facebook");
  return item;
}

// A post page embeds at most five of a carousel's items. Its media set page
// names every item, at a lower resolution than each item's own page.
async function media_set(
  token: string,
  options: ResolveOptions,
): Promise<Media[]> {
  const html = await page_html(
    `${ORIGIN}/media/set/?set=${encodeURIComponent(token)}&type=3`,
    options,
  );
  const edges = find_in_page(html, '"album"', (node) => {
    const album = node["album"] as
      | { media?: { edges?: Array<{ node?: Media }> } }
      | undefined;
    return album?.media?.edges;
  });
  return (edges ?? []).flatMap((edge) => (edge.node?.id ? [edge.node] : []));
}

// A photo the post page carries at full size is used as is; any other item
// is read from its own page.
async function story_items(
  story: Story,
  options: ResolveOptions,
): Promise<MediaItem[]> {
  const attachment = story.attachments?.[0]?.styles?.attachment;
  let media = story_media(story);
  const count = attachment?.all_subattachments?.count ?? 0;
  if (count > media.length && attachment?.mediaset_token) {
    const known = new Map(media.map((item) => [item.id, item]));
    media = (await media_set(attachment.mediaset_token, options)).map(
      (item) => known.get(item.id) ?? item,
    );
  }
  return Promise.all(
    media.map((item) =>
      item.__typename === "Photo" && item.viewer_image?.uri
        ? {
            type: "image" as const,
            url: item.viewer_image.uri,
            filename: `fb-${item.id}.jpg`,
          }
        : linked_item(item, options),
    ),
  );
}

async function story_result(
  story: Story,
  options: ResolveOptions,
): Promise<MediaResult> {
  const urls = await story_items(story, options);
  if (urls.length === 0) {
    throw new ParseError("The post has no photo or video", "facebook");
  }
  const caption = story_caption(story);
  const meta: MediaResult["meta"] = {
    title: caption || "Facebook Post",
    author: story.actors?.[0]?.name || "Unknown",
    platform: "facebook",
  };
  if (caption) meta.description = caption;
  const time = story_time(story);
  if (time) meta.timestamp = time;
  return { urls, headers: { "User-Agent": USER_AGENT }, meta };
}

// A post page focuses its story as node_v2, beside other recent posts of the
// author whose media would otherwise match first.
function focused_story(html: string): Story | undefined {
  return find_in_page(html, '"node_v2"', (node) => {
    const story = node["node_v2"] as Story | undefined;
    return story?.post_id ? story : undefined;
  });
}

export default async function resolve(
  url: string,
  options: ResolveOptions,
): Promise<MediaResult> {
  const html = await page_html(url, options);
  const story = focused_story(html);
  return story ? story_result(story, options) : page_result(html);
}
