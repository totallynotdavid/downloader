import { access, mkdir, open, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import { NetworkError } from "@totallynotdavid/downloader";

export type DownloadResult = {
  path: string;
  bytes: number;
  skipped: boolean;
};

export type DownloadJob = {
  url: string;
  filename: string;
  headers: Record<string, string>;
  // Returns a fresh URL for the same file. Signed CDN URLs expire, and a
  // re-resolve is the only way to get a new one.
  refresh?: () => Promise<string>;
  on_progress?: (received: number, total: number | undefined) => void;
};

// CDN answers for a signed URL that expired or was refused.
const EXPIRED = new Set([403, 410]);

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function request(url: string, headers: Record<string, string>) {
  const res = await fetch(url, { headers });
  if (!res.ok || !res.body) {
    await res.body?.cancel();
    throw new NetworkError(`HTTP ${res.status} for ${url}`, res.status);
  }
  return res;
}

async function fetch_fresh(job: DownloadJob): Promise<Response> {
  try {
    return await request(job.url, job.headers);
  } catch (e) {
    const status = e instanceof NetworkError ? e.statusCode : undefined;
    if (!job.refresh || status === undefined || !EXPIRED.has(status)) throw e;
    return request(await job.refresh(), job.headers);
  }
}

// The filename comes from the site's data, so it is reduced to one path
// segment made of characters every filesystem accepts.
export function safe_filename(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  // oxlint-disable-next-line no-control-regex
  const clean = base.replace(/[<>:"|?*\x00-\x1f]/g, "_").replace(/^\.+/, "");
  if (!clean) throw new Error(`Unusable filename "${name}"`);
  return clean;
}

// Writes to a .part file and renames it when complete, so an interrupted run
// never leaves a file that a later run would skip as already downloaded.
export async function download(
  job: DownloadJob,
  dir: string,
): Promise<DownloadResult> {
  const path = join(dir, safe_filename(job.filename));
  if (await exists(path)) return { path, bytes: 0, skipped: true };

  await mkdir(dir, { recursive: true });
  const res = await fetch_fresh(job);
  const length = Number(res.headers.get("content-length"));
  const total = Number.isFinite(length) && length > 0 ? length : undefined;
  const part = `${path}.part`;
  const file = await open(part, "w");
  let received = 0;
  try {
    for await (const chunk of res.body as AsyncIterable<Uint8Array>) {
      await file.write(chunk);
      received += chunk.byteLength;
      job.on_progress?.(received, total);
    }
  } catch (e) {
    await file.close();
    await rm(part, { force: true });
    throw e;
  }
  await file.close();
  await rename(part, path);
  return { path, bytes: received, skipped: false };
}
