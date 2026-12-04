import { access, mkdir, open, rename, rm, stat } from "node:fs/promises";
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
  // How long the server may send nothing before the download fails.
  idle_ms?: number;
};

// CDN answers for a signed URL that expired or was refused.
const EXPIRED = new Set([403, 410]);

// A stalled connection otherwise hangs the run forever. The limit is on
// silence, not on the whole download, so a large video on a slow link still
// completes.
const IDLE_MS = 30_000;

class IdleTimer {
  readonly #controller = new AbortController();
  readonly #ms: number;
  #timer: ReturnType<typeof setTimeout> | undefined;

  constructor(ms: number) {
    this.#ms = ms;
    this.touch();
  }

  get signal(): AbortSignal {
    return this.#controller.signal;
  }

  touch(): void {
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => this.#controller.abort(), this.#ms);
  }

  stop(): void {
    clearTimeout(this.#timer);
  }

  // The abort surfaces as a DOMException from fetch or the body stream.
  error(e: unknown, url: string): unknown {
    if (!this.signal.aborted) return e;
    const host = new URL(url).host;
    return new NetworkError(
      `${host} sent nothing for ${this.#ms / 1000} s`,
      408,
    );
  }
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function request(
  url: string,
  headers: Record<string, string>,
  idle: IdleTimer,
) {
  idle.touch();
  let res: Response;
  try {
    res = await fetch(url, { headers, signal: idle.signal });
  } catch (e) {
    throw idle.error(e, url);
  }
  if (!res.ok || !res.body) {
    await res.body?.cancel();
    // The host only: a CDN URL carries signed tokens.
    const host = new URL(url).host;
    throw new NetworkError(`HTTP ${res.status} from ${host}`, res.status);
  }
  return res;
}

async function fetch_fresh(
  job: DownloadJob,
  headers: Record<string, string>,
  idle: IdleTimer,
): Promise<{ res: Response; url: string }> {
  try {
    return { res: await request(job.url, headers, idle), url: job.url };
  } catch (e) {
    const status = e instanceof NetworkError ? e.statusCode : undefined;
    if (!job.refresh || status === undefined || !EXPIRED.has(status)) throw e;
    // The re-resolve runs on the library's own timeout.
    idle.stop();
    const url = await job.refresh();
    return { res: await request(url, headers, idle), url };
  }
}

async function size(path: string): Promise<number> {
  try {
    return (await stat(path)).size;
  } catch {
    return 0;
  }
}

type Fetched = { res: Response; url: string; offset: number };

// Asks for the bytes past the .part an earlier run left. Only a 206 whose
// Content-Range starts where the .part ends continues it. A 200 is the whole
// file, and any other range answer, 416 included, fetches the whole file again.
async function fetch_resumed(
  job: DownloadJob,
  part: string,
  idle: IdleTimer,
): Promise<Fetched> {
  const whole = async () => ({
    ...(await fetch_fresh(job, job.headers, idle)),
    offset: 0,
  });
  const offset = await size(part);
  if (offset === 0) return whole();
  let fetched: { res: Response; url: string };
  try {
    const range = { ...job.headers, range: `bytes=${offset}-` };
    fetched = await fetch_fresh(job, range, idle);
  } catch (e) {
    if (e instanceof NetworkError && e.statusCode === 416) return whole();
    throw e;
  }
  const { res } = fetched;
  if (res.status !== 206) return { ...fetched, offset: 0 };
  if (range_start(res) === offset) return { ...fetched, offset };
  await res.body?.cancel();
  return whole();
}

function range_start(res: Response): number | undefined {
  const start = res.headers.get("content-range")?.match(/^bytes (\d+)-/)?.[1];
  return start === undefined ? undefined : Number(start);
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

export async function download(
  job: DownloadJob,
  dir: string,
): Promise<DownloadResult> {
  const path = join(dir, safe_filename(job.filename));
  if (await exists(path)) return { path, bytes: 0, skipped: true };

  await mkdir(dir, { recursive: true });
  const idle = new IdleTimer(job.idle_ms ?? IDLE_MS);
  const part = `${path}.part`;
  try {
    const { res, url, offset } = await fetch_resumed(job, part, idle);
    return await save(res, path, offset, job, () => idle.touch()).catch((e) => {
      throw idle.error(e, url);
    });
  } finally {
    idle.stop();
  }
}

// Writes to a .part file and renames it when complete, so an interrupted run
// never leaves a file that a later run would skip as already downloaded. A
// failed run keeps the .part for the next run to resume.
async function save(
  res: Response,
  path: string,
  offset: number,
  job: DownloadJob,
  on_chunk: () => void,
): Promise<DownloadResult> {
  const length = Number(res.headers.get("content-length"));
  const total =
    Number.isFinite(length) && length > 0 ? offset + length : undefined;
  const part = `${path}.part`;
  const file = await open(part, offset ? "a" : "w");
  let received = offset;
  try {
    for await (const chunk of res.body as AsyncIterable<Uint8Array>) {
      on_chunk();
      await file.write(chunk);
      received += chunk.byteLength;
      job.on_progress?.(received, total);
    }
  } catch (e) {
    await file.close();
    if (received === 0) await rm(part, { force: true });
    throw e;
  }
  await file.close();
  await rename(part, path);
  return { path, bytes: received, skipped: false };
}
