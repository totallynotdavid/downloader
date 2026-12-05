import { BlockedError, NetworkError, ParseError } from "../errors.ts";
import { http_get } from "../http.ts";
import type { InstagramViewer, ResolveOptions } from "../types.ts";
import {
  type GraphqlAuth,
  IG_APP_ID,
  USER_AGENT,
} from "./instagram-graphql.ts";

const ORIGIN = "https://www.instagram.com";

export type SessionTokens = {
  dtsg: string;
  lsd: string;
  viewer: InstagramViewer;
};

export function has_session(options: ResolveOptions): boolean {
  return Boolean(options.cookies?.["sessionid"]);
}

// The v1 API redirects in a loop without ds_user_id. A sessionid begins with
// the account ID and an encoded colon, so a pasted sessionid alone is enough.
function cookie_header(cookies: Record<string, string>): string {
  const user_id = cookies["sessionid"]?.match(/^(\d+)(?:%3A|:)/)?.[1];
  const jar =
    !cookies["ds_user_id"] && user_id
      ? { ...cookies, ds_user_id: user_id }
      : cookies;
  return Object.entries(jar)
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
}

// Instagram refuses a logged-in call that lacks the headers a same-origin
// browser fetch sends (error 1357054), so every session request carries them.
export function session_headers(
  options: ResolveOptions,
  referer: string,
): Record<string, string> {
  const cookies = options.cookies ?? {};
  return {
    Accept: "*/*",
    Cookie: cookie_header(cookies),
    Origin: ORIGIN,
    Referer: referer,
    "Sec-Fetch-Dest": "empty",
    "Sec-Fetch-Mode": "cors",
    "Sec-Fetch-Site": "same-origin",
    "User-Agent": USER_AGENT,
    "X-CSRFToken": cookies["csrftoken"] ?? "",
    "X-IG-App-ID": IG_APP_ID,
  };
}

// Instagram answers a signed-out or flagged session with a redirect to login.
const BLOCKED_STATUSES = new Set([301, 302, 401, 403, 429]);

export async function session_get(
  url: string,
  options: ResolveOptions & { headers: Record<string, string> },
): Promise<Response> {
  try {
    return await http_get(url, { ...options, redirect: "manual" });
  } catch (e) {
    if (e instanceof NetworkError && BLOCKED_STATUSES.has(e.statusCode ?? 0)) {
      throw new BlockedError(
        `Instagram refused the signed-in request (${e.message})`,
        e.statusCode,
      );
    }
    throw e;
  }
}

function token(html: string, name: string): string | undefined {
  const pattern = new RegExp(`"${name}",\\[\\],\\{"token":"([^"]+)"`);
  return html.match(pattern)?.[1];
}

// A logged-in page embeds the request tokens and the viewer. A page without
// them means the session expired or was signed out.
export async function session_tokens(
  options: ResolveOptions,
): Promise<SessionTokens> {
  const res = await session_get(`${ORIGIN}/`, {
    ...options,
    headers: {
      ...session_headers(options, `${ORIGIN}/`),
      Accept: "text/html",
      "Sec-Fetch-Dest": "document",
      "Sec-Fetch-Mode": "navigate",
      "Sec-Fetch-Site": "none",
    },
  });
  const html = await res.text();
  const dtsg = token(html, "DTSGInitialData");
  const lsd = token(html, "LSD");
  const viewer_at = html.indexOf('"PolarisViewer",[],{"data":{');
  const viewer_block =
    viewer_at < 0 ? "" : html.slice(viewer_at, viewer_at + 8000);
  const id = viewer_block.match(/"id":"(\d+)"/)?.[1];
  const username = viewer_block.match(/"username":"([^"]+)"/)?.[1];
  if (!dtsg || !lsd || !id || !username) {
    throw new BlockedError(
      "Instagram session is not signed in; it may have expired",
      401,
    );
  }
  return { dtsg, lsd, viewer: { id, username } };
}

// The parts a logged-in graphql call adds to the logged-out request.
export function session_auth(
  tokens: SessionTokens,
  options: ResolveOptions,
  referer: string,
): GraphqlAuth {
  return {
    body: { av: tokens.viewer.id, fb_dtsg: tokens.dtsg, lsd: tokens.lsd },
    headers: { ...session_headers(options, referer), "X-FB-LSD": tokens.lsd },
  };
}

export async function getInstagramViewer(
  options: ResolveOptions,
): Promise<InstagramViewer> {
  if (!has_session(options)) {
    throw new BlockedError("No Instagram sessionid cookie given", 401);
  }
  return (await session_tokens(options)).viewer;
}

export async function session_media_info(
  media_id: string,
  shortcode: string,
  options: ResolveOptions,
): Promise<unknown> {
  const res = await session_get(`${ORIGIN}/api/v1/media/${media_id}/info/`, {
    ...options,
    headers: session_headers(options, `${ORIGIN}/p/${shortcode}/`),
  });
  const json = (await res.json().catch(() => null)) as {
    items?: unknown[];
  } | null;
  if (!json) throw new ParseError("Response is not JSON", "instagram");
  const item = json.items?.[0];
  if (!item) throw new NetworkError("Instagram post not found", 404);
  return item;
}
