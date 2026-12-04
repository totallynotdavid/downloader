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

const server = Bun.serve({
  port: 0,
  fetch(req) {
    const path = new URL(req.url).pathname;
    hits.push(path);
    if (path === "/fresh") return new Response(BODY);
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

  test("gives up on a body that stops arriving", async () => {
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
    expect(await readdir(dir)).toEqual([]);
  });

  test("an interrupted write leaves no file behind", async () => {
    const job = {
      url: `${base}/fresh`,
      filename: "d.bin",
      headers: {},
      on_progress: () => {
        throw new Error("interrupted");
      },
    };
    await expect(download(job, dir)).rejects.toThrow("interrupted");
    expect(await readdir(dir)).toEqual([]);
  });
});
