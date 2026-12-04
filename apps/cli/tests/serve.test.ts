import { afterAll, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ENTRY = join(import.meta.dir, "..", "src", "index.ts");
const dir = await mkdtemp(join(tmpdir(), "downloader-serve-"));
const config = join(dir, "config");

afterAll(() => rm(dir, { recursive: true, force: true }));

// Sends each request as one line, closes stdin, and returns every line the
// server wrote with the replies indexed by id.
async function exchange(requests: unknown[]) {
  const child = Bun.spawn([process.execPath, ENTRY, "serve"], {
    env: {
      ...process.env,
      DOWNLOADER_CONFIG_DIR: config,
      DOWNLOADER_NO_UPDATE_CHECK: "1",
    },
    stdin: "pipe",
    stdout: "pipe",
    stderr: "pipe",
  });
  for (const request of requests) {
    const line =
      typeof request === "string" ? request : JSON.stringify(request);
    child.stdin.write(`${line}\n`);
  }
  await child.stdin.end();
  const [stdout, code] = await Promise.all([
    new Response(child.stdout).text(),
    child.exited,
  ]);
  const lines = stdout
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  const replies = new Map(
    lines.filter((line) => "id" in line).map((line) => [line.id, line]),
  );
  return { lines, replies, code };
}

describe("downloader serve", () => {
  test("announces the protocol, answers by id and exits when stdin ends", async () => {
    const { lines, replies, code } = await exchange([
      { id: 1, method: "session" },
      { id: 2, method: "history" },
    ]);
    expect(code).toBe(0);
    expect(lines[0]).toEqual({ event: "ready", data: { protocol: 1 } });
    expect(replies.get(1)).toEqual({ id: 1, ok: true, data: null });
    expect(replies.get(2)).toEqual({ id: 2, ok: true, data: [] });
  });

  test("answers a bad line, an unknown method and bad params with error codes", async () => {
    const { replies } = await exchange([
      "not json",
      { id: 1, method: "format_disk" },
      { id: 2, method: "list", params: { target: "https://example.com/" } },
      { id: 3, method: "more", params: { listing: 9 } },
      { id: 4, method: "login", params: { pasted: "nothing here" } },
    ]);
    expect(replies.get(null)?.error.code).toBe("bad_request");
    expect(replies.get(1)).toEqual({
      id: 1,
      ok: false,
      error: { code: "no_method", message: "No such method: format_disk" },
    });
    expect(replies.get(2)?.error.code).toBe("usage");
    expect(replies.get(3)?.error.code).toBe("usage");
    expect(replies.get(4)?.error.code).toBe("no_session");
  });

  test("downloads in order, skipping a post the history holds in that folder", async () => {
    const folder = join(dir, "out");
    const file = join(folder, "one.jpg");
    const url = "https://www.instagram.com/p/Df147tCiAyB/";
    await mkdir(folder, { recursive: true });
    await mkdir(config, { recursive: true });
    await writeFile(file, "jpg");
    await writeFile(
      join(config, "history.jsonl"),
      `${JSON.stringify({ url, files: [file], at: "2026-12-04T00:00:00Z" })}\n`,
    );
    const { replies } = await exchange([
      { id: 1, method: "download", params: { url, folder: "out" } },
      // An unsupported site fails before any request.
      {
        id: 2,
        method: "download",
        params: { url: "https://example.com/post/1", folder },
      },
      { id: 3, method: "download", params: { url, folder } },
    ]);
    expect(replies.get(1)?.error.code).toBe("usage");
    expect(replies.get(2)?.error.code).toBe("unsupported");
    expect(replies.get(3)).toEqual({
      id: 3,
      ok: true,
      data: { url, files: [file], skipped: true },
    });
  });
});
