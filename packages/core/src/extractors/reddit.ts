import { http_get } from "../http.ts";
import {
  NetworkError,
  ParseError,
  PlatformNotSupportedError,
} from "../errors.ts";
import { route } from "../router.ts";
import type { MediaItem, MediaResult, ResolveOptions } from "../types.ts";

// Anonymous requests to www.reddit.com and its .json API end on a login wall
// or a script challenge. embed.reddit.com still serves the post as HTML.
const EMBED_ORIGIN = "https://embed.reddit.com";

// The embed page needs a subreddit in its path but serves any post under any
// name; with the wrong one it omits the post body and names the real
// permalink in canonical-url-updater.
const PLACEHOLDER_SUBREDDIT = "u";

const IMAGE_EXTENSION_REGEX = /\.(jpe?g|png|gif|webp)$/i;

type PostRef = { id: string; subreddit?: string };

type ScreenviewData = {
  post?: {
    id?: string;
    url?: string;
    type?: string;
    created_timestamp?: number;
  };
};

type PackagedMedia = {
  playbackMp4s?: {
    permutations?: Array<{
      source?: { url?: string; dimensions?: { height?: number } };
    }>;
  };
};

function unescape_html(text: string): string {
  return text.replace(
    /&(?:#(\d+)|#x([\da-f]+)|(amp|lt|gt|quot|apos));/gi,
    (_, dec: string, hex: string, name: string) => {
      if (dec) return String.fromCodePoint(Number.parseInt(dec, 10));
      if (hex) return String.fromCodePoint(Number.parseInt(hex, 16));
      const named: Record<string, string> = {
        amp: "&",
        lt: "<",
        gt: ">",
        quot: '"',
        apos: "'",
      };
      return named[name.toLowerCase()] ?? "";
    },
  );
}

function attribute(html: string, pattern: RegExp): string | undefined {
  const raw = html.match(pattern)?.[1];
  return raw === undefined ? undefined : unescape_html(raw);
}

function post_ref(url: URL): PostRef | null {
  if (url.hostname === "redd.it") {
    const id = url.pathname.split("/")[1];
    return id ? { id } : null;
  }
  const permalink = url.pathname.match(
    /^\/(r|u|user)\/([^/]+)\/comments\/([a-z0-9]+)/i,
  );
  if (permalink?.[2] && permalink[3]) {
    const subreddit = permalink[1] === "r" ? permalink[2] : `u_${permalink[2]}`;
    return { subreddit, id: permalink[3] };
  }
  const bare = url.pathname.match(/^\/(?:comments|gallery)\/([a-z0-9]+)/i);
  return bare?.[1] ? { id: bare[1] } : null;
}

// A share link (/r/<sub>/s/<token>) redirects to the permalink.
async function resolve_ref(
  url: string,
  options: ResolveOptions,
): Promise<PostRef> {
  const parsed = new URL(url);
  const direct = post_ref(parsed);
  if (direct) return direct;
  if (/^\/r\/[^/]+\/s\/[^/]+/.test(parsed.pathname)) {
    const res = await http_get(url, options);
    const landed = post_ref(new URL(res.url || url));
    if (landed) return landed;
  }
  throw new ParseError("Could not find a post ID in the URL", "reddit");
}

async function embed_page(
  ref: PostRef,
  options: ResolveOptions,
): Promise<string> {
  const fetch_page = async (subreddit: string) =>
    (
      await http_get(
        `${EMBED_ORIGIN}/r/${subreddit}/comments/${ref.id}/`,
        options,
      )
    ).text();

  const html = await fetch_page(ref.subreddit ?? PLACEHOLDER_SUBREDDIT);
  const canonical = attribute(
    html,
    /id="canonical-url-updater"[^>]*\svalue="([^"]*)"/,
  );
  const path = canonical?.match(/\/(r|user)\/([^/]+)\/comments\//);
  // A post on a user profile lives in the subreddit u_<name>.
  const real = path?.[1] === "user" ? `u_${path[2]}` : path?.[2];
  if (!real) {
    throw new NetworkError("The Reddit post was not found or was removed", 404);
  }
  if (real.toLowerCase() === ref.subreddit?.toLowerCase()) return html;
  return fetch_page(real);
}

// The player lists muxed MP4s in packaged-media-json on only some page loads.
async function video_items(
  html: string,
  id: string,
  video_url: string | undefined,
  options: ResolveOptions,
): Promise<MediaItem[]> {
  const json = attribute(
    html,
    /<shreddit-player[^>]*\spackaged-media-json="([^"]*)"/,
  );
  const media = json ? (JSON.parse(json) as PackagedMedia) : undefined;
  const best = (media?.playbackMp4s?.permutations ?? [])
    .filter((p) => p.source?.url)
    .toSorted(
      (a, b) =>
        (b.source?.dimensions?.height ?? 0) -
        (a.source?.dimensions?.height ?? 0),
    )[0];
  if (best?.source?.url) {
    return [
      { type: "video", url: best.source.url, filename: `reddit-${id}.mp4` },
    ];
  }
  if (!video_url?.startsWith("https://v.redd.it/")) {
    throw new ParseError("No downloadable video found", "reddit");
  }
  return dash_items(video_url, id, options);
}

type Representation = { file: string; rank: number };

// The DASH manifest keeps video and audio in separate files.
async function dash_items(
  video_url: string,
  id: string,
  options: ResolveOptions,
): Promise<MediaItem[]> {
  const base = `${video_url.replace(/\/$/, "")}/`;
  const mpd = await (await http_get(`${base}DASHPlaylist.mpd`, options)).text();
  const video: Representation[] = [];
  const audio: Representation[] = [];
  for (const [block] of mpd.matchAll(
    /<Representation\b[^>]*>[\s\S]*?<\/Representation>/g,
  )) {
    const file = block.match(/<BaseURL>([^<]+)<\/BaseURL>/)?.[1];
    const height = block.match(/\sheight="(\d+)"/)?.[1];
    const bandwidth = block.match(/\sbandwidth="(\d+)"/)?.[1];
    if (!file) continue;
    if (height) video.push({ file, rank: Number(height) });
    else if (block.includes('mimeType="audio/')) {
      audio.push({ file, rank: Number(bandwidth ?? 0) });
    }
  }
  const top = (list: Representation[]) =>
    list.toSorted((a, b) => b.rank - a.rank)[0];
  const best_video = top(video);
  if (!best_video) {
    throw new ParseError("No downloadable video found", "reddit");
  }
  const best_audio = top(audio);
  if (!best_audio) {
    return [
      {
        type: "video",
        url: base + best_video.file,
        filename: `reddit-${id}.mp4`,
      },
    ];
  }
  return [
    {
      type: "video",
      url: base + best_video.file,
      filename: `reddit-${id}-video.mp4`,
    },
    {
      type: "audio",
      url: base + best_audio.file,
      filename: `reddit-${id}-audio.m4a`,
    },
  ];
}

// The carousel shows resized previews named <slug>-v0-<media id>.<ext>; the
// original sits at i.redd.it/<media id>.<ext>.
function gallery_items(html: string): MediaItem[] {
  const start = html.indexOf("<gallery-carousel");
  const end = html.indexOf("</gallery-carousel>", start);
  if (start === -1 || end === -1) return [];
  const carousel = html.slice(start, end);
  const files = new Set<string>();
  for (const match of carousel.matchAll(
    /preview\.redd\.it\/(?:[^"/?]*-v0-)?([a-z0-9]+\.[a-z0-9]+)\?/gi,
  )) {
    if (match[1]) files.add(match[1]);
  }
  return [...files].map((file) => ({
    type: "image",
    url: `https://i.redd.it/${file}`,
    filename: `reddit-${file}`,
  }));
}

function post_meta(
  html: string,
  created_ms: number | undefined,
): MediaResult["meta"] {
  const title = attribute(
    html,
    /<h1 class="line-clamp-3[^"]*"[^>]*>([^<]*)<\/h1>/,
  );
  const posted_by = html.slice(html.indexOf("Posted by"));
  const author = attribute(
    posted_by,
    /^Posted by\s*<\/span>\s*<(?:a|span)\b[^>]*>([^<]*)</,
  );
  const meta: MediaResult["meta"] = {
    title: title?.trim() || "Reddit post",
    author: author?.trim() || "Unknown",
    platform: "reddit",
  };
  const likes = html.match(
    /<faceplate-number number="(-?\d+)"[^>]*>\s*<\/faceplate-number>\s*upvotes?/,
  )?.[1];
  if (likes) meta.likes = Number.parseInt(likes, 10);
  if (typeof created_ms === "number" && Number.isFinite(created_ms)) {
    meta.timestamp = Math.floor(created_ms / 1000);
  }
  return meta;
}

// A link post points elsewhere. Another supported site resolves it; a direct
// image link is returned as is.
async function link_result(
  link: string,
  options: ResolveOptions,
): Promise<MediaResult | MediaItem[]> {
  const target = new URL(link);
  const extractor = route(link);
  if (extractor && extractor !== resolve) return extractor(link, options);
  if (IMAGE_EXTENSION_REGEX.test(target.pathname)) {
    const file = target.pathname.split("/").pop() ?? "image.jpg";
    return [{ type: "image", url: link, filename: `reddit-${file}` }];
  }
  throw new PlatformNotSupportedError(link);
}

export default async function resolve(
  url: string,
  options: ResolveOptions,
): Promise<MediaResult> {
  try {
    const ref = await resolve_ref(url, options);
    const html = await embed_page(ref, options);
    const data = attribute(html, /<shreddit-screenview-data data="([^"]*)"/);
    const post = data ? (JSON.parse(data) as ScreenviewData).post : undefined;
    if (!post) {
      throw new NetworkError(
        "The Reddit post was not found or was removed",
        404,
      );
    }
    const id = post.id?.replace(/^t3_/, "") || ref.id;
    const meta = post_meta(html, post.created_timestamp);

    let urls: MediaItem[];
    if (post.type === "video") {
      urls = await video_items(html, id, post.url, options);
    } else if (post.type === "gallery") {
      urls = gallery_items(html);
    } else if (post.type === "image" && post.url) {
      const file = new URL(post.url).pathname.split("/").pop() ?? `${id}.jpg`;
      urls = [{ type: "image", url: post.url, filename: `reddit-${file}` }];
    } else if (post.type === "link" && post.url) {
      const linked = await link_result(post.url, options);
      if (!Array.isArray(linked)) return linked;
      urls = linked;
    } else {
      throw new NetworkError("The Reddit post has no media", 404);
    }

    if (urls.length === 0) {
      throw new ParseError("No media found in post", "reddit");
    }
    return { urls, headers: {}, meta };
  } catch (e: unknown) {
    if (
      e instanceof NetworkError ||
      e instanceof ParseError ||
      e instanceof PlatformNotSupportedError
    ) {
      throw e;
    }
    const message = e instanceof Error ? e.message : "Unknown error";
    throw new ParseError(message, "reddit");
  }
}
