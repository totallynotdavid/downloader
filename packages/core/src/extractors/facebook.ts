import { http_get } from "../http.ts";
import { NetworkError, ParseError } from "../errors.ts";
import type { MediaResult, ResolveOptions } from "../types.ts";

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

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

function fetch_page(url: string, options: ResolveOptions): Promise<Response> {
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

export default async function resolve(
  url: string,
  options: ResolveOptions,
): Promise<MediaResult> {
  const html = await (await fetch_page(url, options)).text();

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
  throw new ParseError("No video or photo found on the page", "facebook");
}
