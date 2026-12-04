import { afterAll, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ENTRY = join(import.meta.dir, "..", "src", "index.ts");
const config_dir = await mkdtemp(join(tmpdir(), "downloader-cli-"));

afterAll(() => rm(config_dir, { recursive: true, force: true }));

async function run(...args: string[]) {
  const child = Bun.spawn([process.execPath, ENTRY, ...args], {
    env: { ...process.env, DOWNLOADER_CONFIG_DIR: config_dir, NO_COLOR: "1" },
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
  });
  const [stdout, stderr, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  return { stdout, stderr, code };
}

describe("cli", () => {
  test("no arguments prints help to stderr and exits 2", async () => {
    const r = await run();
    expect(r.code).toBe(2);
    expect(r.stdout).toBe("");
    expect(r.stderr).toContain(
      "downloader <url | @user | profile URL> [options]",
    );
  });

  test("--help exits 0", async () => {
    const r = await run("--help");
    expect(r.code).toBe(0);
    expect(r.stderr).toContain("Commands:");
  });

  test("command help lists its options", async () => {
    const r = await run("@natgeo", "--help");
    expect(r.code).toBe(0);
    expect(r.stderr).toContain("--pick <list>");
  });

  test("--version prints the package version to stdout", async () => {
    const pkg = JSON.parse(
      await readFile(join(import.meta.dir, "..", "package.json"), "utf8"),
    );
    const r = await run("--version");
    expect(r.code).toBe(0);
    expect(r.stdout.trim()).toBe(pkg.version);
  });

  test("an unknown flag suggests the closest one", async () => {
    const r = await run("@natgeo", "--lmit", "3");
    expect(r.code).toBe(2);
    expect(r.stderr).toContain("Unknown option --lmit");
    expect(r.stderr).toContain("Did you mean --limit?");
  });

  test("an unknown command suggests the closest one", async () => {
    const r = await run("logn");
    expect(r.code).toBe(2);
    expect(r.stderr).toContain("Did you mean downloader login?");
  });

  test("posts off a terminal needs a selection flag", async () => {
    const r = await run("@natgeo");
    expect(r.code).toBe(2);
    expect(r.stderr).toContain("--all, --limit <n> or --pick <list>");
  });

  test("selection flags are mutually exclusive", async () => {
    const r = await run("@natgeo", "--all", "--limit", "2");
    expect(r.code).toBe(2);
  });

  test("whoami without a session fails with a JSON envelope", async () => {
    const r = await run("whoami", "--json");
    expect(r.code).toBe(1);
    expect(JSON.parse(r.stdout)).toEqual({
      ok: false,
      error: {
        code: "not_logged_in",
        message: "No Instagram session is saved",
        hint: "Run downloader login.",
      },
    });
  });

  test("login off a terminal without cookies is a usage error", async () => {
    const r = await run("login");
    expect(r.code).toBe(2);
  });

  test("gui --no-open prints the address of a page that serves the app", async () => {
    const child = Bun.spawn(
      [process.execPath, ENTRY, "gui", "--no-open", "-o", config_dir],
      {
        env: { ...process.env, DOWNLOADER_CONFIG_DIR: config_dir },
        stdin: "ignore",
        stdout: "pipe",
        stderr: "ignore",
      },
    );
    try {
      const reader = child.stdout.getReader();
      const line = new TextDecoder().decode((await reader.read()).value);
      const url = new URL(line.trim());
      expect(url.hostname).toBe("127.0.0.1");

      const page = await fetch(url.origin);
      expect(await page.text()).toContain('src="view.js"');
      const folder = await fetch(`${url.origin}/rpc/folder`, {
        method: "POST",
        headers: { "x-token": url.hash.slice(1) },
        body: "{}",
      });
      expect(await folder.json()).toEqual({ ok: true, data: config_dir });
    } finally {
      child.kill();
    }
  });

  test("a post the history holds in the output dir is skipped before any request", async () => {
    const out = join(config_dir, "out");
    const file = join(out, "one.jpg");
    await mkdir(out, { recursive: true });
    await writeFile(file, "jpeg");
    // example.com has no extractor, so only the history can make this pass.
    const url = "https://example.com/p/one";
    await writeFile(
      join(config_dir, "history.jsonl"),
      `${JSON.stringify({ url, files: [file], at: "2026-12-04T00:00:00Z" })}\n`,
    );

    const kept = await run(`${url}/?utm=x`, "-o", out, "--json");
    expect(kept.code).toBe(0);
    expect(JSON.parse(kept.stdout).data).toEqual({
      url: `${url}/?utm=x`,
      files: [{ path: file, bytes: 4, skipped: true }],
    });

    const batch = await run(url, url, "-o", out);
    expect(batch.code).toBe(0);
    expect(batch.stderr).toContain("Saved 2 files from 2 posts");

    const elsewhere = await run(url, "-o", join(config_dir, "elsewhere"));
    expect(elsewhere.code).not.toBe(0);
  });
});
