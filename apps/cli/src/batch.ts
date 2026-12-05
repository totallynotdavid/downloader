import type { Post } from "@totallynotdavid/downloader";
import { describe } from "./errors.ts";
import { record_metadata } from "./metadata.ts";
import {
  already_saved,
  resolve_url,
  type Saved,
  save_media,
} from "./fetch-media.ts";
import { color, log, success, warn } from "./output.ts";
import {
  type Cookies,
  history_key,
  saved_posts,
} from "@totallynotdavid/downloader-shared";

export type Failed = { url: string; code: string; message: string };

export type Batch = { saved: Saved[]; failed: Failed[]; tried: number };

// Failures every later post would hit too. Any other failure belongs to its
// post, and the batch moves on to the next one.
const STOPS_BATCH = new Set([
  "cancelled",
  "blocked",
  "session_refused",
  "rate_limited",
]);

export type BatchOptions = {
  // The total when known, asked before each post, since a streamed source
  // learns it late.
  total: () => number | undefined;
  // A session the source already needed, such as the one that listed posts.
  cookies?: () => Cookies | undefined;
  // Appends each saved post's metadata to posts.jsonl in dir.
  metadata?: boolean;
};

// Resolves and saves each post in order. A listed post that arrives resolved
// skips resolve. Once a post needed the saved session, the rest start with it
// instead of failing anonymously first.
export async function save_batch(
  targets: AsyncIterable<string | Post> | Iterable<string | Post>,
  dir: string,
  options: BatchOptions,
): Promise<Batch> {
  const saved: Saved[] = [];
  const failed: Failed[] = [];
  let tried = 0;
  let session: Cookies | undefined;
  const history = await saved_posts();
  for await (const target of targets) {
    const url = typeof target === "string" ? target : target.url;
    const listed = typeof target === "string" ? undefined : target.resolved;
    const total = options.total();
    log(color.dim(`[${++tried}${total ? `/${total}` : ""}] ${url}`));
    const kept = await already_saved(url, dir, history);
    if (kept) {
      saved.push(kept);
      continue;
    }
    try {
      const { media, cookies } = listed
        ? { media: listed, cookies: options.cookies?.() }
        : await resolve_url(url, session ?? options.cookies?.());
      session = cookies ?? session;
      const post = await save_media(url, media, dir, cookies);
      saved.push(post);
      if (options.metadata) await record_metadata(dir, post, media.meta);
      // A post listed twice in one batch is saved once.
      history.set(history_key(url), {
        url,
        files: post.files.map((f) => f.path),
        at: new Date().toISOString(),
      });
    } catch (e) {
      const { code, message } = describe(e);
      if (STOPS_BATCH.has(code)) throw e;
      warn(`${url} failed: ${message}`);
      failed.push({ url, code, message });
    }
  }
  return { saved, failed, tried };
}

// Prints the closing summary and returns the exit code.
export function report(batch: Batch, dir: string): number {
  const files = batch.saved.reduce((n, s) => n + s.files.length, 0);
  success(
    `Saved ${plural(files, "file")} from ${plural(batch.saved.length, "post")} to ${dir}`,
  );
  if (batch.failed.length)
    warn(`${plural(batch.failed.length, "post")} failed`);
  return batch.failed.length ? 1 : 0;
}

function plural(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}
