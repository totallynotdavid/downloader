import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import {
  mkdtemp,
  readdir,
  readFile,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NetworkError } from "@totallynotdavid/downloader";
import { download } from "../src/download.ts";

const BODY = "x".repeat(64 * 1024);
let hits: string[] = [];
let ranges: (string | null)[] = [];

// Answers a Range request the way a CDN does: 206 with the asked bytes, or 416
// when the range starts past the end.
function ranged(req: Request): Response {
  const range = req.headers.get("range");
  ranges.push(range);
  const asked = range?.match(/^bytes=(\d+)-(\d*)$/);
  if (!asked) return new Response(BODY);
  const start = Number(asked[1]);
  if (start >= BODY.length) {
    return new Response(null, {
      status: 416,
      headers: { "content-range": `bytes */${BODY.length}` },
    });
  }
  const end = Math.min(Number(asked[2] || Infinity), BODY.length - 1);
  return new Response(BODY.slice(start, end + 1), {
    status: 206,
    headers: { "content-range": `bytes ${start}-${end}/${BODY.length}` },
  });
}

const MiB10 = 10 * 1024 * 1024;

const server = Bun.serve({
  port: 0,
  fetch(req) {
    const path = new URL(req.url).pathname;
    hits.push(path);
    if (path === "/fresh") return new Response(BODY);
    if (path === "/ranged") return ranged(req);
    if (path === "/expired") return new Response("gone", { status: 403 });
    if (path === "/missing") return new Response("no", { status: 404 });
    if (path === "/silent") return new Promise<Response>(() => {});
    if (path === "/stall") {
      // One chunk, then the connection stays open with nothing more.
      return new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(new TextEncoder().encode("first"));
          },
        }),
      );
    }
    return new Response("?", { status: 500 });
  },
});
const base = `http://localhost:${server.port}`;
const dir = await mkdtemp(join(tmpdir(), "downloader-dl-"));

afterAll(async () => {
  server.stop(true);
  await rm(dir, { recursive: true, force: true });
});

beforeEach(async () => {
  hits = [];
  ranges = [];
  for (const name of await readdir(dir)) await rm(join(dir, name));
});

describe("download", () => {
  test("writes the file and reports progress", async () => {
    const seen: number[] = [];
    const result = await download(
      {
        url: `${base}/fresh`,
        filename: "a.bin",
        headers: {},
        on_progress: (received) => seen.push(received),
      },
      dir,
    );
    expect(result).toEqual({
      path: join(dir, "a.bin"),
      bytes: BODY.length,
      skipped: false,
    });
    expect(await readFile(result.path, "utf8")).toBe(BODY);
    expect(seen.at(-1)).toBe(BODY.length);
    expect(await readdir(dir)).toEqual(["a.bin"]);
  });

  test("skips a file that already exists without a request", async () => {
    await writeFile(join(dir, "a.bin"), "old");
    const result = await download(
      { url: `${base}/fresh`, filename: "a.bin", headers: {} },
      dir,
    );
    expect(result.skipped).toBe(true);
    expect(hits).toEqual([]);
    expect(await readFile(join(dir, "a.bin"), "utf8")).toBe("old");
  });

  test("re-resolves an expired URL once", async () => {
    const result = await download(
      {
        url: `${base}/expired`,
        filename: "b.bin",
        headers: {},
        refresh: async () => `${base}/fresh`,
      },
      dir,
    );
    expect(hits).toEqual(["/expired", "/fresh"]);
    expect((await stat(result.path)).size).toBe(BODY.length);
  });

  test("does not re-resolve a 404", async () => {
    let refreshed = false;
    const job = {
      url: `${base}/missing`,
      filename: "c.bin",
      headers: {},
      refresh: async () => {
        refreshed = true;
        return `${base}/fresh`;
      },
    };
    await expect(download(job, dir)).rejects.toBeInstanceOf(NetworkError);
    expect(refreshed).toBe(false);
  });

  test("a filename with a path stays inside the directory", async () => {
    const result = await download(
      { url: `${base}/fresh`, filename: "../../etc/x:y.bin", headers: {} },
      dir,
    );
    expect(result.path).toBe(join(dir, "x_y.bin"));
    expect(await readdir(dir)).toEqual(["x_y.bin"]);
  });

  test("gives up on a server that never answers", async () => {
    const job = {
      url: `${base}/silent`,
      filename: "e.bin",
      headers: {},
      idle_ms: 200,
    };
    await expect(download(job, dir)).rejects.toMatchObject({
      name: "NetworkError",
      statusCode: 408,
    });
    expect(await readdir(dir)).toEqual([]);
  });

  test("gives up on a body that stops arriving and keeps what came", async () => {
    const job = {
      url: `${base}/stall`,
      filename: "f.bin",
      headers: {},
      idle_ms: 200,
    };
    await expect(download(job, dir)).rejects.toMatchObject({
      name: "NetworkError",
      statusCode: 408,
    });
    expect(await readdir(dir)).toEqual(["f.bin.part"]);
    expect(await readFile(join(dir, "f.bin.part"), "utf8")).toBe("first");
  });

  test("asks for a large file one chunk at a time", async () => {
    const result = await download(
      {
        url: `${base}/ranged`,
        filename: "h.bin",
        headers: {},
        chunk_bytes: 30_000,
      },
      dir,
    );
    expect(ranges).toEqual([
      "bytes=0-29999",
      "bytes=30000-59999",
      "bytes=60000-89999",
    ]);
    expect(await readFile(result.path, "utf8")).toBe(BODY);
    expect(result.bytes).toBe(BODY.length);
  });

  test("asks for 10 MiB chunks by default", async () => {
    await download(
      { url: `${base}/ranged`, filename: "h.bin", headers: {} },
      dir,
    );
    expect(ranges).toEqual([`bytes=0-${MiB10 - 1}`]);
  });

  test("an interrupted write leaves only the .part", async () => {
    const job = {
      url: `${base}/fresh`,
      filename: "d.bin",
      headers: {},
      on_progress: () => {
        throw new Error("interrupted");
      },
    };
    await expect(download(job, dir)).rejects.toThrow("interrupted");
    expect(await readdir(dir)).toEqual(["d.bin.part"]);
  });
});

describe("download resume", () => {
  const part = join(dir, "g.bin.part");

  test("asks for the rest of a .part and appends it", async () => {
    await writeFile(part, BODY.slice(0, 1000));
    const seen: [number, number | undefined][] = [];
    const result = await download(
      {
        url: `${base}/ranged`,
        filename: "g.bin",
        headers: {},
        on_progress: (received, total) => seen.push([received, total]),
        chunk_bytes: 40_000,
      },
      dir,
    );
    expect(ranges).toEqual(["bytes=1000-40999", "bytes=41000-80999"]);
    expect(await readFile(result.path, "utf8")).toBe(BODY);
    expect(seen.at(-1)).toEqual([BODY.length, BODY.length]);
    expect(await readdir(dir)).toEqual(["g.bin"]);
  });

  test("starts over when the server ignores the range", async () => {
    await writeFile(part, "stale");
    const result = await download(
      { url: `${base}/fresh`, filename: "g.bin", headers: {} },
      dir,
    );
    expect(await readFile(result.path, "utf8")).toBe(BODY);
  });

  test("starts over when the .part runs past the end", async () => {
    await writeFile(part, `${BODY}extra`);
    const result = await download(
      { url: `${base}/ranged`, filename: "g.bin", headers: {} },
      dir,
    );
    expect(ranges).toEqual([
      `bytes=${BODY.length + 5}-${BODY.length + 5 + MiB10 - 1}`,
      `bytes=0-${MiB10 - 1}`,
    ]);
    expect(await readFile(result.path, "utf8")).toBe(BODY);
  });

  test("an expired URL keeps the range on the fresh one", async () => {
    await writeFile(part, BODY.slice(0, 10));
    const result = await download(
      {
        url: `${base}/expired`,
        filename: "g.bin",
        headers: {},
        refresh: async () => `${base}/ranged`,
      },
      dir,
    );
    expect(ranges).toEqual([`bytes=10-${10 + MiB10 - 1}`]);
    expect(await readFile(result.path, "utf8")).toBe(BODY);
  });
});
