import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { request as http_request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = await mkdtemp(join(tmpdir(), "downloader-gui-"));
process.env["DOWNLOADER_CONFIG_DIR"] = join(dir, "config");
const { start_gui } = await import("../src/index.ts");

let gui: Awaited<ReturnType<typeof start_gui>>;
let base: string;
let token: string;

beforeAll(async () => {
  gui = await start_gui({ folder: dir, open: false, idle_ms: 200 });
  const url = new URL(gui.url);
  base = url.origin;
  token = url.hash.slice(1);
});

afterAll(async () => {
  gui.close();
  await gui.closed;
  await rm(dir, { recursive: true, force: true });
});

function call(name: string, params: unknown, headers = { "x-token": token }) {
  return fetch(`${base}/rpc/${name}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(params),
  });
}

describe("gui server", () => {
  test("serves the page with a strict content security policy", async () => {
    const res = await fetch(`${base}/`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-security-policy")).toContain(
      "default-src 'none'",
    );
    expect(await res.text()).toContain('src="view.js"');
  });

  test("refuses a call without the launch token", async () => {
    expect((await call("folder", {}, { "x-token": "" })).status).toBe(403);
    expect(
      (await call("folder", {}, { "x-token": "x".repeat(43) })).status,
    ).toBe(403);
  });

  test("refuses a request that names another host", async () => {
    const status = await new Promise<number>((done, fail) => {
      const url = new URL(base);
      http_request(
        {
          host: url.hostname,
          port: url.port,
          path: "/",
          headers: { host: `evil.example:${url.port}` },
        },
        (res) => {
          res.resume();
          done(res.statusCode ?? 0);
        },
      )
        .on("error", fail)
        .end();
    });
    expect(status).toBe(421);
  });

  test("answers calls with the token", async () => {
    const folder = await (await call("folder", {})).json();
    expect(folder).toEqual({ ok: true, data: dir });

    const target = join(dir, "picked", "deeper");
    const set = await (await call("set_folder", { path: target })).json();
    expect(set).toEqual({ ok: true, data: target });
    expect((await stat(target)).isDirectory()).toBe(true);

    const unknown = await call("constructor", {});
    expect(unknown.status).toBe(404);
  });

  test("reveal accepts only a path the history recorded", async () => {
    const reply = await (await call("reveal", { path: "/etc/passwd" })).json();
    expect(reply).toEqual({
      ok: false,
      error: "That file is not in the history",
    });
  });

  test("streams events to a page and refuses a stream without the token", async () => {
    expect((await fetch(`${base}/events?token=nope`)).status).toBe(403);

    const res = await fetch(
      `${base}/events?token=${encodeURIComponent(token)}`,
    );
    expect(res.headers.get("content-type")).toBe("text/event-stream");
    const reader = res.body!.getReader();
    const first = new TextDecoder().decode((await reader.read()).value);
    expect(first).toContain(": open");

    // A post the history lacks fails to resolve and reports that as an event.
    await call("download", { urls: ["https://example.com/p/none"] });
    const frame = new TextDecoder().decode((await reader.read()).value);
    expect(frame).toStartWith("event: finished\n");
    const data = JSON.parse(frame.split("data: ")[1]!);
    expect(data).toMatchObject({ url: "https://example.com/p/none", files: 0 });
    expect(data.error).toBeString();
    await reader.cancel();
  });

  test("skips a saved post only in the folder that holds its files", async () => {
    const url = "https://example.com/p/kept";
    const kept = join(dir, "kept");
    await mkdir(kept, { recursive: true });
    await mkdir(join(dir, "config"), { recursive: true });
    await writeFile(join(kept, "one.jpg"), "jpeg");
    await writeFile(
      join(dir, "config", "history.jsonl"),
      `${JSON.stringify({ url, files: [join(kept, "one.jpg")], at: "2026-12-04T00:00:00Z" })}\n`,
    );
    const res = await fetch(
      `${base}/events?token=${encodeURIComponent(token)}`,
    );
    const reader = res.body!.getReader();
    await reader.read();
    const finished = async () => {
      const frame = new TextDecoder().decode((await reader.read()).value);
      return JSON.parse(frame.split("data: ")[1]!);
    };

    await call("set_folder", { path: kept });
    await call("download", { urls: [url] });
    expect(await finished()).toEqual({ url, files: 1, skipped: true });

    // example.com has no extractor, so a copy elsewhere fails to resolve.
    await call("set_folder", { path: join(dir, "elsewhere") });
    await call("download", { urls: [url] });
    expect((await finished()).error).toBeString();
    await reader.cancel();
  });
});

test("the server closes once no page stays connected", async () => {
  const idle = await start_gui({
    folder: dir,
    open: false,
    idle_ms: 50,
    first_ms: 50,
  });
  await idle.closed;
  await expect(fetch(new URL(idle.url).origin)).rejects.toThrow();
});
