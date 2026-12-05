import { appendFile, mkdir } from "node:fs/promises";
import { basename, join } from "node:path";
import type { MediaResult } from "@totallynotdavid/downloader";
import type { Saved } from "./fetch-media.ts";

export const METADATA_FILE = "posts.jsonl";

// Appends one line per saved post to posts.jsonl in dir. The thumbnail is a
// signed URL that expires and the title repeats the caption, so both are left
// out. Counts change over time; saved_at dates them.
export async function record_metadata(
  dir: string,
  saved: Saved,
  meta: MediaResult["meta"],
): Promise<void> {
  const { thumbnail: _thumbnail, title: _title, ...kept } = meta;
  const line = {
    url: saved.url,
    ...kept,
    files: saved.files.map((f) => basename(f.path)),
    saved_at: new Date().toISOString(),
  };
  await mkdir(dir, { recursive: true });
  await appendFile(join(dir, METADATA_FILE), `${JSON.stringify(line)}\n`);
}
