import { type MediaResult, resolve } from "@totallynotdavid/downloader";
import { download } from "./download.ts";
import { color, format_bytes, log, spin } from "./output.ts";
import { type Cookies, with_session } from "./session.ts";

export type Saved = {
  url: string;
  files: Array<{ path: string; bytes: number; skipped: boolean }>;
};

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

// Downloads every file of one resolved post into dir, one at a time, with a
// progress line per file.
export async function save_media(
  url: string,
  media: MediaResult,
  dir: string,
  cookies?: Cookies,
): Promise<Saved> {
  const files: Saved["files"] = [];
  for (const item of media.urls) {
    const spinner = spin(`Downloading ${item.filename}`);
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
        on_progress: (received, total) => {
          const size = total
            ? `${format_bytes(received)} / ${format_bytes(total)}`
            : format_bytes(received);
          spinner.text(`Downloading ${item.filename} ${color.dim(size)}`);
        },
      },
      dir,
    );
    spinner.stop();
    log(
      result.skipped
        ? `${color.dim("–")} ${item.filename} ${color.dim("exists, skipped")}`
        : `${color.green("✔")} ${item.filename} ${color.dim(format_bytes(result.bytes))}`,
    );
    files.push(result);
  }
  return { url, files };
}
