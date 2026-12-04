import path from "node:path";
import { http_get } from "../http.ts";
import { NetworkError, ParseError } from "../errors.ts";
import type { MediaItem, MediaResult, ResolveOptions } from "../types.ts";

const CLIENT_ID = "546c25a59c58ad7";
const API = "https://api.imgur.com/3";
const ALPHANUMERIC_REGEX = /^[a-zA-Z0-9]+$/;

type ImgurPost = {
  id: string;
  title: string | null;
  account_url: string | null;
  account_id: number | null;
  views?: number;
  ups?: number | null;
  downs?: number | null;
  comment_count?: number | null;
  datetime?: number;
  type?: string;
  link: string;
  images?: Array<{ id: string; type: string; link: string }>;
};

async function api<T>(
  route: string,
  options: ResolveOptions,
): Promise<T | undefined> {
  const res = await http_get(
    `${API}/${route}${route.includes("?") ? "&" : "?"}client_id=${CLIENT_ID}`,
    options,
  );
  return ((await res.json()) as { data?: T }).data;
}

// The id is the last path segment, or the end of a gallery slug such as
// /gallery/some-title-<id>.
function post_id(url_obj: URL): string {
  const last_part = url_obj.pathname.split("/").filter(Boolean).pop();
  let id = last_part?.split(".")[0];
  if (!id) throw new ParseError("Invalid Imgur URL: no ID found", "imgur");
  const candidate = id.split("-").pop();
  if (
    candidate &&
    candidate.length >= 5 &&
    ALPHANUMERIC_REGEX.test(candidate)
  ) {
    id = candidate;
  }
  return id;
}

// Only a gallery post names its author and votes; an album or an image names
// the uploader by account id alone.
function endpoint(url_obj: URL, id: string): string {
  const parts = url_obj.pathname.split("/");
  if (parts.includes("gallery")) return `gallery/${id}`;
  if (parts.includes("a")) return `album/${id}`;
  return `image/${id}`;
}

async function author(
  post: ImgurPost,
  options: ResolveOptions,
): Promise<string> {
  if (post.account_url) return post.account_url;
  if (!post.account_id) return "Unknown";
  try {
    const account = await api<{ url?: string }>(
      `account/?account_id=${post.account_id}`,
      options,
    );
    return account?.url || "Unknown";
  } catch (e) {
    // A deleted account leaves the post up; the author is then unknown.
    if (e instanceof NetworkError) return "Unknown";
    throw e;
  }
}

function media_items(post: ImgurPost): MediaItem[] {
  return (post.images ?? [post])
    .filter((img) => img.link)
    .map((img) => ({
      type: img.type?.startsWith("video") ? "video" : "image",
      url: img.link,
      filename: `imgur-${img.id}${path.extname(img.link) || ".jpg"}`,
    }));
}

export default async function resolve(
  url: string,
  options: ResolveOptions,
): Promise<MediaResult> {
  try {
    const url_obj = new URL(url);
    const post = await api<ImgurPost>(
      endpoint(url_obj, post_id(url_obj)),
      options,
    );
    if (!post) throw new ParseError("Imgur API returned no data", "imgur");

    const urls = media_items(post);
    if (urls.length === 0) {
      throw new ParseError("No media links found", "imgur");
    }

    const meta: MediaResult["meta"] = {
      title: post.title || "Imgur Media",
      author: await author(post, options),
      platform: "imgur",
    };
    if (post.views) meta.views = post.views;
    if (typeof post.ups === "number") {
      meta.likes = post.ups - (post.downs ?? 0);
    }
    if (typeof post.comment_count === "number") {
      meta.comments = post.comment_count;
    }
    if (post.datetime) meta.timestamp = post.datetime;
    return { urls, headers: {}, meta };
  } catch (e: unknown) {
    if (e instanceof NetworkError || e instanceof ParseError) throw e;
    const message = e instanceof Error ? e.message : "Unknown error";
    throw new ParseError(message, "imgur");
  }
}
