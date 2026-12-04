import { stat } from "node:fs/promises";
import { dirname } from "node:path";
import { type MediaResult, resolve } from "@totallynotdavid/downloader";
import {
  type Cookies,
  type DownloadResult,
  download,
  history_key,
  remember,
  type Saved as Remembered,
  with_session,
} from "@totallynotdavid/downloader-shared";
import { color, format_bytes, log, spin } from "./output.ts";

export type Saved = {
  url: string;
  files: Array<{ path: string; bytes: number; skipped: boolean }>;
};

// Follows one file's download: the terminal draws a spinner, serve sends
// events.
export type FileWatch = {
  progress(received: number, total: number | undefined): void;
  done(result: DownloadResult): void;
};

export type Watch = (filename: string) => FileWatch;

export async function resolve_url(
  url: string,
  cookies?: Cookies,
): Promise<{ media: MediaResult; cookies: Cookies | undefined }> {
  const { value, cookies: used } = await with_session(
    (jar) => resolve(url, jar ? { cookies: jar } : {}),
    cookies,
  );
  return { media: value, cookies: used };
}

// Downloads every file of one resolved post into dir, one at a time.
export async function save_media(
  url: string,
  media: MediaResult,
  dir: string,
  cookies?: Cookies,
  watch: Watch = terminal_watch,
): Promise<Saved> {
  const files: Saved["files"] = [];
  for (const item of media.urls) {
    const file = watch(item.filename);
    const result = await download(
      {
        url: item.url,
        filename: item.filename,
        headers: media.headers,
        refresh: async () => {
          const fresh = await resolve_url(url, cookies);
          const match = fresh.media.urls.find(
            (u) => u.filename === item.filename,
          );
          if (!match) throw new Error(`${item.filename} is gone from ${url}`);
          return match.url;
        },
        on_progress: file.progress,
      },
      dir,
    );
    file.done(result);
    files.push(result);
  }
  await remember(
    url,
    files.map((f) => f.path),
  );
  return { url, files };
}

function terminal_watch(filename: string): FileWatch {
  const spinner = spin(`Downloading ${filename}`);
  return {
    progress: (received, total) => {
      const size = total
        ? `${format_bytes(received)} / ${format_bytes(total)}`
        : format_bytes(received);
      spinner.text(`Downloading ${filename} ${color.dim(size)}`);
    },
    done: (result) => {
      spinner.stop();
      log(
        result.skipped
          ? `${color.dim("–")} ${filename} ${color.dim("exists, skipped")}`
          : `${color.green("✔")} ${filename} ${color.dim(format_bytes(result.bytes))}`,
      );
    },
  };
}

// A post the history holds with every file still in dir is done and needs no
// request. Files saved to another directory do not count: -o asks for a copy
// there.
export async function saved_in(
  url: string,
  dir: string,
  history: Map<string, Remembered>,
): Promise<Saved | undefined> {
  const entry = history.get(history_key(url));
  if (!entry || entry.files.some((path) => dirname(path) !== dir)) return;
  const files = await Promise.all(
    entry.files.map(async (path) => ({
      path,
      bytes: (await stat(path)).size,
      skipped: true,
    })),
  );
  return { url, files };
}

export async function already_saved(
  url: string,
  dir: string,
  history: Map<string, Remembered>,
): Promise<Saved | undefined> {
  const kept = await saved_in(url, dir, history);
  if (kept) {
    log(`${color.dim("–")} ${url} ${color.dim("already saved, skipped")}`);
  }
  return kept;
}
