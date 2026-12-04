import { http_get, http_post } from "../http.ts";
import { NetworkError, ParseError } from "../errors.ts";
import type { MediaItem, MediaResult, ResolveOptions } from "../types.ts";

const INNERTUBE_KEY = "AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8";
const INNERTUBE_PLAYER_URL = `https://www.youtube.com/youtubei/v1/player?key=${INNERTUBE_KEY}`;
const INNERTUBE_NEXT_URL = `https://www.youtube.com/youtubei/v1/next?key=${INNERTUBE_KEY}`;

type Client = {
  id: string;
  context: Record<string, string> & {
    clientName: string;
    clientVersion: string;
    userAgent: string;
  };
};

// Both clients get direct URLs that need no signature decipher and no PO
// token. ANDROID and IOS now serve SABR-only formats, or adaptive URLs that
// stop after about 60 seconds without a PO token.
const IOS_PRODUCER: Client = {
  id: "92",
  context: {
    clientName: "IOS_PRODUCER",
    clientVersion: "0.147.945",
    deviceMake: "Apple",
    deviceModel: "iPhone16,2",
    osName: "iPhone",
    osVersion: "18.3.2.22D82",
    userAgent:
      "com.google.ios.youtubeproducer/0.147.945 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)",
  },
};

// VISIONOS asks for a bot check unless the request carries visitorData.
const VISIONOS: Client = {
  id: "101",
  context: {
    clientName: "VISIONOS",
    clientVersion: "1.02",
    deviceMake: "Apple",
    deviceModel: "RealityDevice17,1",
    osName: "visionOS",
    osVersion: "26.5.23O471",
    userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15",
  },
};

// The player response carries no like or comment counts. /next provides them.
const TV_CLIENT = {
  clientName: "TVHTML5",
  clientVersion: "7.20240101",
  hl: "en",
  gl: "US",
};

type YoutubePlayerResponse = {
  playabilityStatus?: { status: string; reason?: string };
  videoDetails?: {
    title: string;
    author: string;
    viewCount: string;
    shortDescription?: string;
    thumbnail?: {
      thumbnails: Array<{ url: string; width: number; height: number }>;
    };
  };
  streamingData?: {
    formats?: Array<YoutubeFormat>;
    adaptiveFormats?: Array<YoutubeFormat>;
  };
};

type YoutubeFormat = {
  url?: string;
  mimeType: string;
  width?: number;
  bitrate: number;
  audioChannels?: number;
};

const VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}/;
const VIDEO_PATH_REGEX = /^\/(?:shorts|embed)\/([^/]+)/;

function extract_video_id(url: string): string | null {
  const parsed = new URL(url);
  const hostname = parsed.hostname.replace(/^www\./, "");
  let candidate: string | null | undefined;
  if (hostname === "youtu.be") {
    candidate = parsed.pathname.split("/")[1];
  } else if (parsed.pathname === "/watch") {
    candidate = parsed.searchParams.get("v");
  } else {
    candidate = parsed.pathname.match(VIDEO_PATH_REGEX)?.[1];
  }
  return candidate?.match(VIDEO_ID_REGEX)?.[0] ?? null;
}

function extract_publish_timestamp(html: string): number | undefined {
  const match = html.match(/"publishDate":"([^"]+)"/);
  if (!match?.[1]) return undefined;
  const ts = Math.floor(new Date(match[1]).getTime() / 1000);
  return Number.isFinite(ts) ? ts : undefined;
}

// The path to the engagement counts in /next shifts across clients, so search
// by key and take the first match.
function deep_find(obj: unknown, key: string): unknown {
  if (typeof obj !== "object" || obj === null) return undefined;
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (k === key) return v;
    const found = deep_find(v, key);
    if (found !== undefined) return found;
  }
  return undefined;
}

function parse_abbreviated_number(text: string): number | undefined {
  const match = text.trim().match(/^([\d.]+)\s*([KkMmBb]?)$/);
  if (!match?.[1]) return undefined;
  const multipliers: Record<string, number> = { k: 1e3, m: 1e6, b: 1e9 };
  const suffix = (match[2] ?? "").toLowerCase();
  return Math.round(Number.parseFloat(match[1]) * (multipliers[suffix] ?? 1));
}

function collect_formats(data: YoutubePlayerResponse | null): YoutubeFormat[] {
  if (!data?.streamingData) return [];
  return [
    ...(data.streamingData.formats || []),
    ...(data.streamingData.adaptiveFormats || []),
  ];
}

function playable(data: YoutubePlayerResponse): boolean {
  return (
    data.playabilityStatus?.status === "OK" &&
    collect_formats(data).some((f) => f.url)
  );
}

function unplayable(data: YoutubePlayerResponse): never {
  const status = data.playabilityStatus?.status;
  const reason = data.playabilityStatus?.reason;
  // LOGIN_REQUIRED is the bot check, or an age gate this tool cannot pass.
  if (status === "LOGIN_REQUIRED") {
    throw new NetworkError(`YouTube: ${reason || "sign-in required"}`, 403);
  }
  if (status === "ERROR") {
    throw new NetworkError(`YouTube: ${reason || "video unavailable"}`, 404);
  }
  if (status === "OK") {
    throw new ParseError("No downloadable formats found", "youtube");
  }
  throw new NetworkError(`YouTube: ${reason || "video not playable"}`);
}

function select_urls(formats: YoutubeFormat[], video_id: string): MediaItem[] {
  const urls: MediaItem[] = [];

  const combined = formats
    .filter(
      (f) =>
        f.url &&
        f.audioChannels &&
        f.audioChannels > 0 &&
        f.width &&
        f.width > 0,
    )
    .toSorted((a, b) => (b.width || 0) - (a.width || 0))[0];

  if (combined?.url) {
    urls.push({
      type: "video",
      url: combined.url,
      filename: `youtube-${video_id}.mp4`,
    });
  }

  const video_only = formats
    .filter(
      (f) =>
        f.url &&
        f.width &&
        f.width > 0 &&
        (!f.audioChannels || f.audioChannels === 0) &&
        f.mimeType.includes("video/mp4"),
    )
    .toSorted((a, b) => (b.width || 0) - (a.width || 0))[0];

  const audio_only = formats
    .filter(
      (f) =>
        f.url &&
        f.audioChannels &&
        f.audioChannels > 0 &&
        (!f.width || f.width === 0) &&
        f.mimeType.includes("audio/mp4"),
    )
    .toSorted((a, b) => b.bitrate - a.bitrate)[0];

  if (
    video_only?.url &&
    video_only.width &&
    video_only.width > (combined?.width || 0)
  ) {
    const ext = video_only.mimeType.includes("webm") ? "webm" : "mp4";
    urls.push({
      type: "video",
      url: video_only.url,
      filename: `youtube-${video_id}-video.${ext}`,
    });

    if (audio_only?.url) {
      urls.push({
        type: "audio",
        url: audio_only.url,
        filename: `youtube-${video_id}-audio.m4a`,
      });
    }
  }

  if (urls.length === 0) {
    throw new ParseError("No downloadable formats found", "youtube");
  }

  return urls;
}

export default async function resolve(
  url: string,
  options: ResolveOptions,
): Promise<MediaResult> {
  try {
    const video_id = extract_video_id(url);
    if (!video_id) {
      throw new ParseError("Could not extract video ID from URL", "youtube");
    }

    const timeout = options.timeout ?? 15_000;
    const request_headers = {
      "Accept-Language": "en-US,en;q=0.9",
      ...options.headers,
    };

    const player = async (client: Client, visitor?: string) => {
      const res = await http_post(
        INNERTUBE_PLAYER_URL,
        JSON.stringify({
          videoId: video_id,
          context: {
            client: {
              ...client.context,
              hl: "en",
              gl: "US",
              ...(visitor ? { visitorData: visitor } : {}),
            },
          },
          contentCheckOk: true,
          racyCheckOk: true,
        }),
        {
          headers: {
            ...request_headers,
            "Content-Type": "application/json",
            "User-Agent": client.context.userAgent,
            "X-Youtube-Client-Name": client.id,
            "X-Youtube-Client-Version": client.context.clientVersion,
            ...(visitor ? { "X-Goog-Visitor-Id": visitor } : {}),
          },
          timeout,
        },
      );
      return (await res.json()) as YoutubePlayerResponse;
    };

    // The player response carries the media. /next and the watch page are
    // best-effort enrichments that degrade by omitting their fields.
    const [first, next_data, html] = await Promise.all([
      player(IOS_PRODUCER),
      http_post(
        INNERTUBE_NEXT_URL,
        JSON.stringify({ videoId: video_id, context: { client: TV_CLIENT } }),
        {
          headers: {
            ...request_headers,
            "Content-Type": "application/json",
            "X-Youtube-Client-Name": "7",
            "X-Youtube-Client-Version": TV_CLIENT.clientVersion,
          },
          timeout,
        },
      )
        .then((r) => r.json() as Promise<unknown>)
        .catch(() => null),
      http_get(`https://www.youtube.com/watch?v=${video_id}`, {
        headers: request_headers,
        timeout,
      })
        .then((r) => r.text())
        .catch(() => null),
    ]);

    let data = first;
    const visitor = html?.match(/"VISITOR_DATA":"([^"]+)"/)?.[1];
    if (!playable(data) && visitor) {
      const fallback = await player(VISIONOS, visitor).catch(() => null);
      if (fallback && playable(fallback)) data = fallback;
    }
    if (!playable(data)) unplayable(data);

    const urls = select_urls(collect_formats(data), video_id);

    const title = data.videoDetails?.title || "YouTube video";
    const author = data.videoDetails?.author || "Unknown";
    const views = data.videoDetails?.viewCount
      ? Number.parseInt(data.videoDetails.viewCount, 10)
      : undefined;
    const thumbnails = data.videoDetails?.thumbnail?.thumbnails;
    const thumbnail_url = thumbnails?.length
      ? thumbnails[thumbnails.length - 1]?.url
      : undefined;

    const meta: MediaResult["meta"] = {
      title,
      author,
      platform: "youtube",
    };
    if (data.videoDetails?.shortDescription) {
      meta.description = data.videoDetails.shortDescription;
    }
    if (thumbnail_url) {
      meta.thumbnail = thumbnail_url;
    }
    if (views !== undefined && Number.isFinite(views)) {
      meta.views = views;
    }
    const publish_ts = html ? extract_publish_timestamp(html) : undefined;
    if (publish_ts !== undefined) {
      meta.timestamp = publish_ts;
    }
    if (next_data) {
      const likes = deep_find(next_data, "likeCount");
      if (typeof likes === "number" && Number.isFinite(likes)) {
        meta.likes = likes;
      }
      const comment_count = deep_find(next_data, "commentCount");
      if (typeof comment_count === "object" && comment_count !== null) {
        const text = (comment_count as { simpleText?: string }).simpleText;
        const parsed = text ? parse_abbreviated_number(text) : undefined;
        if (parsed !== undefined) meta.comments = parsed;
      }
    }

    return {
      urls,
      headers: {},
      meta,
    };
  } catch (e: unknown) {
    if (e instanceof NetworkError || e instanceof ParseError) throw e;
    const message = e instanceof Error ? e.message : "Unknown error";
    throw new ParseError(message, "youtube");
  }
}
