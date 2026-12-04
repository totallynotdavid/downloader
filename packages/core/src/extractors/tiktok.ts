import { createHash } from "node:crypto";
import { http_get } from "../http.ts";
import { NetworkError, ParseError } from "../errors.ts";
import type { MediaItem, MediaResult, ResolveOptions } from "../types.ts";

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36";
const REFERER = "https://www.tiktok.com/";
const STATE =
  /<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application\/json">([\s\S]*?)<\/script>/;
// The challenge asks for a number below this bound.
const CHALLENGE_LIMIT = 1_000_000;

type Item = {
  id: string;
  desc?: string;
  createTime?: number | string;
  author?: { uniqueId?: string; nickname?: string };
  stats?: {
    diggCount?: number;
    playCount?: number;
    commentCount?: number;
    shareCount?: number;
  };
  video?: {
    playAddr?: string;
    bitrateInfo?: Array<{ PlayAddr?: { UrlList?: string[] } }>;
  };
  imagePost?: { images?: Array<{ imageURL?: { urlList?: string[] } }> };
  music?: { playUrl?: string };
};

type Detail = {
  statusCode?: number;
  statusMsg?: string;
  itemInfo?: { itemStruct?: Item };
};

type Jar = Map<string, string>;

function keep_cookies(jar: Jar, res: Response): void {
  for (const line of res.headers.getSetCookie()) {
    const pair = line.split(";", 1)[0] ?? "";
    const at = pair.indexOf("=");
    if (at > 0) jar.set(pair.slice(0, at).trim(), pair.slice(at + 1));
  }
}

function cookie_header(jar: Jar): string {
  return [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
}

async function get_page(
  url: string,
  jar: Jar,
  options: ResolveOptions,
): Promise<string> {
  const res = await http_get(url, {
    ...options,
    headers: {
      "User-Agent": USER_AGENT,
      ...(jar.size ? { Cookie: cookie_header(jar) } : {}),
      ...options.headers,
    },
  });
  keep_cookies(jar, res);
  return res.text();
}

function class_of(html: string, id: string): string | undefined {
  return html.match(new RegExp(`id="${id}" class="([^"]*)"`))?.[1];
}

function base64(text: string): string {
  return Buffer.from(text).toString("base64");
}

// TikTok answers a first visit with a proof-of-work page: find n such that
// sha256(a + n) is the given digest, then send the answer back as a cookie.
function solve_challenge(html: string, jar: Jar): boolean {
  const name = class_of(html, "wci");
  const encoded = class_of(html, "cs");
  if (!name || !encoded) return false;
  const challenge = JSON.parse(Buffer.from(encoded, "base64").toString()) as {
    v: { a: string; c: string };
    d?: string;
  };
  const expected = Buffer.from(challenge.v.c, "base64");
  const prefix = createHash("sha256").update(
    Buffer.from(challenge.v.a, "base64"),
  );
  for (let n = 0; n <= CHALLENGE_LIMIT; n++) {
    if (!prefix.copy().update(String(n)).digest().equals(expected)) continue;
    challenge.d = base64(String(n));
    jar.set(name, base64(JSON.stringify(challenge)));
    const extra = class_of(html, "rci");
    const value = class_of(html, "rs");
    if (extra && value) jar.set(extra, value);
    return true;
  }
  return false;
}

function read_item(html: string): Item {
  const json = html.match(STATE)?.[1];
  if (!json) throw new ParseError("No post data on the page", "tiktok");
  const state = JSON.parse(json) as Record<string, Record<string, Detail>>;
  const detail = state["__DEFAULT_SCOPE__"]?.["webapp.video-detail"];
  const item = detail?.itemInfo?.itemStruct;
  if (detail?.statusCode === 0 && item) return item;
  const reason = detail?.statusMsg || `status ${detail?.statusCode}`;
  throw new NetworkError(`TikTok did not return the post: ${reason}`, 404);
}

function media(item: Item): MediaItem[] {
  const images = item.imagePost?.images
    ?.map((image) => image.imageURL?.urlList?.[0])
    .filter((url): url is string => Boolean(url));
  if (images?.length) {
    const urls: MediaItem[] = images.map((url, i) => ({
      type: "image",
      url,
      filename: `tiktok-${item.id}-${i + 1}.jpg`,
    }));
    const music = item.music?.playUrl;
    if (music) {
      urls.push({
        type: "audio",
        url: music,
        filename: `tiktok-${item.id}-audio.mp3`,
      });
    }
    return urls;
  }
  const video =
    item.video?.playAddr ||
    item.video?.bitrateInfo?.[0]?.PlayAddr?.UrlList?.[0];
  return video
    ? [{ type: "video", url: video, filename: `tiktok-${item.id}.mp4` }]
    : [];
}

function meta(item: Item): MediaResult["meta"] {
  const result: MediaResult["meta"] = {
    title: item.desc || "TikTok post",
    author: item.author?.nickname || item.author?.uniqueId || "Unknown",
    platform: "tiktok",
  };
  const ts = Number(item.createTime);
  if (Number.isFinite(ts) && ts > 0) result.timestamp = ts;
  const stats = item.stats ?? {};
  if (stats.diggCount !== undefined) result.likes = stats.diggCount;
  if (stats.playCount !== undefined) result.views = stats.playCount;
  if (stats.commentCount !== undefined) result.comments = stats.commentCount;
  if (stats.shareCount !== undefined) result.shares = stats.shareCount;
  return result;
}

const POST_ID = /\/(?:video|photo)\/(\d+)/;

// A share link (vm.tiktok.com, /t/) redirects to the post, or to the home
// page once it has expired.
async function post_id(url: string, options: ResolveOptions): Promise<string> {
  const direct = url.match(POST_ID)?.[1];
  if (direct) return direct;
  const res = await http_get(url, {
    ...options,
    headers: { "User-Agent": USER_AGENT, ...options.headers },
  });
  await res.body?.cancel();
  const id = res.url.match(POST_ID)?.[1];
  if (!id) {
    throw new NetworkError(
      "The TikTok link leads to no post. It may have expired.",
      404,
    );
  }
  return id;
}

export default async function resolve(
  url: string,
  options: ResolveOptions,
): Promise<MediaResult> {
  const id = await post_id(url, options);

  // The video path serves photo posts too.
  const page = `https://www.tiktok.com/@i/video/${id}`;
  const jar: Jar = new Map();
  let html = await get_page(page, jar, options);
  if (!STATE.test(html) && solve_challenge(html, jar)) {
    html = await get_page(page, jar, options);
  }
  const item = read_item(html);
  const urls = media(item);
  if (!urls.length)
    throw new ParseError("No media found in the post", "tiktok");

  // The video CDN answers 403 without the session's chain token.
  const token = jar.get("tt_chain_token");
  return {
    urls,
    headers: {
      Referer: REFERER,
      ...(token ? { Cookie: `tt_chain_token=${token}` } : {}),
    },
    meta: meta(item),
  };
}
