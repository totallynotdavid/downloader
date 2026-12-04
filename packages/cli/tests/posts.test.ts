import { afterAll, beforeEach, describe, expect, mock, test } from "bun:test";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as core from "@totallynotdavid/downloader";

const server = Bun.serve({
  port: 0,
  fetch: () => new Response("media"),
});
const base = `http://localhost:${server.port}`;

const posts: core.Post[] = ["a", "b", "c"].map((shortcode) => ({
  shortcode,
  url: `https://www.instagram.com/p/${shortcode}/`,
  author: "acct",
  type: "image",
  thumbnail: "",
}));

let listing: (options: core.ListPostsOptions) => Promise<core.PostPage>;

mock.module("@totallynotdavid/downloader", () => ({
  ...core,
  listInstagramPosts: (_: string, options: core.ListPostsOptions) =>
    listing(options),
  resolve: async (url: string): Promise<core.MediaResult> => {
    const shortcode = url.split("/").at(-2);
    if (shortcode === "b")
      throw new core.ParseError("no media in b", "instagram");
    return {
      urls: [{ type: "image", url: base, filename: `${shortcode}.jpg` }],
      headers: {},
      meta: { title: "", author: "acct", platform: "instagram" },
    };
  },
}));

const { main } = await import("../src/main.ts");

const root = await mkdtemp(join(tmpdir(), "downloader-posts-"));
const out = join(root, "out");
const config = join(root, "config");
process.env["DOWNLOADER_CONFIG_DIR"] = config;

afterAll(async () => {
  server.stop(true);
  await rm(root, { recursive: true, force: true });
});

beforeEach(async () => {
  await rm(out, { recursive: true, force: true });
  await rm(config, { recursive: true, force: true });
  listing = async () => ({ posts });
});

// Runs the CLI in-process and returns its exit code and the JSON envelope.
async function run(...args: string[]) {
  const lines: string[] = [];
  const write = process.stdout.write;
  process.stdout.write = ((chunk: string) => {
    lines.push(chunk);
    return true;
  }) as typeof process.stdout.write;
  try {
    const code = await main([...args, "--json"]);
    return { code, envelope: JSON.parse(lines.join("")) };
  } finally {
    process.stdout.write = write;
  }
}

describe("downloader @user", () => {
  test("a post that fails does not stop the others", async () => {
    const { code, envelope } = await run("@acct", "--all", "-o", out);
    expect(code).toBe(1);
    expect((await readdir(out)).toSorted()).toEqual(["a.jpg", "c.jpg"]);
    expect(envelope.meta.failed).toEqual([
      {
        url: posts[1]?.url,
        code: "parse",
        message: "[instagram] no media in b",
      },
    ]);
    expect(envelope.data).toHaveLength(2);
  });

  test("a block on the saved session names the session", async () => {
    await Bun.write(
      join(config, "auth.json"),
      JSON.stringify({ instagram: { cookies: { sessionid: "s" } } }),
    );
    listing = async () => {
      throw new core.BlockedError("refused", 401);
    };
    const { code, envelope } = await run("@acct", "--list");
    expect(code).toBe(1);
    expect(envelope.error.code).toBe("session_refused");
  });

  test("an anonymous block without a session keeps the login hint", async () => {
    listing = async () => {
      throw new core.BlockedError("refused", 401);
    };
    const { code, envelope } = await run("@acct", "--list");
    expect(code).toBe(1);
    expect(envelope.error.code).toBe("blocked");
    expect(envelope.error.hint).toContain("downloader login");
  });
});
