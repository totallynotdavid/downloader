import path from "node:path";
import { http_get } from "../http.ts";
import { NetworkError, ParseError } from "../errors.ts";
import type { MediaItem, MediaResult, ResolveOptions } from "../types.ts";

// FxTwitter serves a post's media as JSON without a login. It answers any
// /status/<id> path, so the author in the URL does not matter.
const API_BASE = "https://api.fxtwitter.com/status/";

type FxMedia = { type: string; url: string };

type FxTweet = {
  id: string;
  text?: string;
  author?: { name?: string; screen_name?: string };
  created_timestamp?: number;
  likes?: number;
  views?: number | null;
  replies?: number;
  retweets?: number;
  media?: { all?: FxMedia[] };
};

function post_id(url: string): string {
  const id = new URL(url).pathname.match(/\/status(?:es)?\/(\d+)/)?.[1];
  if (!id) throw new ParseError("No post ID in the URL", "twitter");
  return id;
}

function to_item(media: FxMedia, id: string, index: number): MediaItem {
  const type = media.type === "photo" ? "image" : "video";
  const ext =
    path.extname(new URL(media.url).pathname) ||
    (type === "image" ? ".jpg" : ".mp4");
  return {
    type,
    url: media.url,
    filename: `twitter-${id}-${index + 1}${ext}`,
  };
}

function to_meta(tweet: FxTweet): MediaResult["meta"] {
  const meta: MediaResult["meta"] = {
    title: tweet.text || "X post",
    author: `${tweet.author?.name} (@${tweet.author?.screen_name})`,
    platform: "twitter",
  };
  if (tweet.likes !== undefined) meta.likes = tweet.likes;
  if (typeof tweet.views === "number") meta.views = tweet.views;
  if (tweet.replies !== undefined) meta.comments = tweet.replies;
  if (tweet.retweets !== undefined) meta.reposts = tweet.retweets;
  if (tweet.created_timestamp !== undefined) {
    meta.timestamp = tweet.created_timestamp;
  }
  return meta;
}

export default async function resolve(
  url: string,
  options: ResolveOptions,
): Promise<MediaResult> {
  try {
    const id = post_id(url);
    const response = await http_get(`${API_BASE}${id}`, options);
    const { tweet } = (await response.json()) as { tweet?: FxTweet };
    const media = tweet?.media?.all ?? [];
    if (!tweet || media.length === 0) {
      throw new ParseError("No media found in the post", "twitter");
    }
    return {
      urls: media.map((m, i) => to_item(m, tweet.id, i)),
      headers: {},
      meta: to_meta(tweet),
    };
  } catch (e: unknown) {
    if (e instanceof NetworkError || e instanceof ParseError) throw e;
    const message = e instanceof Error ? e.message : "Unknown error";
    throw new ParseError(message, "twitter");
  }
}
