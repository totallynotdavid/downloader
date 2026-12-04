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
  // The most bytes one request asks for.
  chunk_bytes?: number;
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
  url: string,
  headers: Record<string, string>,
  idle: IdleTimer,
): Promise<{ res: Response; url: string }> {
  try {
    return { res: await request(url, headers, idle), url };
  } catch (e) {
    const status = e instanceof NetworkError ? e.statusCode : undefined;
    if (!job.refresh || status === undefined || !EXPIRED.has(status)) throw e;
    // The re-resolve runs on the library's own timeout.
    idle.stop();
    const fresh = await job.refresh();
    return { res: await request(fresh, headers, idle), url: fresh };
  }
}

async function size(path: string): Promise<number> {
  try {
    return (await stat(path)).size;
  } catch {
    return 0;
  }
}

// googlevideo.com sends about 30 KB/s for a request with no Range or with a
// range over 10 MiB, and full speed for a range of 10 MiB or less.
const CHUNK = 10 * 1024 * 1024;

type Chunk = {
  res: Response;
  url: string;
  // Where the body starts in the file: 0 for a whole-file 200.
  start: number;
  total: number | undefined;
};

// Asks for one chunk at offset. A server that ignores Range answers 200
// with the whole file. A 416 past the start means the .part is unusable, so the
// file starts over.
async function fetch_chunk(
  job: DownloadJob,
  url: string,
  offset: number,
  idle: IdleTimer,
): Promise<Chunk> {
  const range = `bytes=${offset}-${offset + (job.chunk_bytes ?? CHUNK) - 1}`;
  let fetched: { res: Response; url: string };
  try {
    fetched = await fetch_fresh(job, url, { ...job.headers, range }, idle);
  } catch (e) {
    if (offset > 0 && e instanceof NetworkError && e.statusCode === 416) {
      return fetch_chunk(job, url, 0, idle);
    }
    throw e;
  }
  const { res } = fetched;
  if (res.status !== 206) {
    const length = Number(res.headers.get("content-length"));
    return { ...fetched, start: 0, total: length > 0 ? length : undefined };
  }
  const match = res.headers
    .get("content-range")
    ?.match(/^bytes (\d+)-\d+\/(\d+|\*)$/);
  const start = Number(match?.[1]);
  if (start !== offset) {
    await res.body?.cancel();
    if (offset === 0) {
      throw new NetworkError(`Bad range from ${new URL(url).host}`, 502);
    }
    return fetch_chunk(job, url, 0, idle);
  }
  const total = match?.[2] === "*" ? undefined : Number(match?.[2]);
  return { ...fetched, start, total };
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
  // The file grows in a .part and is renamed when complete, so an interrupted
  // run never leaves a file that a later run would skip as downloaded. The next
  // run resumes from the .part's size.
  const part = `${path}.part`;
  let url = job.url;
  let offset = await size(part);
  try {
    for (;;) {
      const chunk = await fetch_chunk(job, url, offset, idle);
      url = chunk.url;
      const end = await append(chunk, part, job, () => idle.touch()).catch(
        (e) => {
          throw idle.error(e, url);
        },
      );
      const done =
        chunk.res.status !== 206 ||
        (chunk.total === undefined
          ? end - chunk.start < (job.chunk_bytes ?? CHUNK)
          : end >= chunk.total);
      if (done) {
        await rename(part, path);
        return { path, bytes: end, skipped: false };
      }
      if (end === chunk.start) {
        throw new NetworkError(`Empty range from ${new URL(url).host}`, 502);
      }
      offset = end;
    }
  } finally {
    idle.stop();
  }
}

// Writes one response body into the .part at chunk.start and returns the
// offset where it ended.
async function append(
  chunk: Chunk,
  part: string,
  job: DownloadJob,
  on_data: () => void,
): Promise<number> {
  const file = await open(part, chunk.start ? "a" : "w");
  let received = chunk.start;
  try {
    for await (const data of chunk.res.body as AsyncIterable<Uint8Array>) {
      on_data();
      await file.write(data);
      received += data.byteLength;
      job.on_progress?.(received, chunk.total);
    }
  } catch (e) {
    await file.close();
    if (received === 0) await rm(part, { force: true });
    throw e;
  }
  await file.close();
  return received;
}
