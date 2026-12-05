import { afterAll, beforeEach, describe, expect, mock, test } from "bun:test";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import * as core from "@totallynotdavid/downloader";

const server = Bun.serve({
  port: 0,
  fetch: (req) =>
    new URL(req.url).pathname === "/denied"
      ? new Response("no", { status: 403 })
      : new Response("media"),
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
// Listing and resolving append here in call order.
let events: string[] = [];

mock.module("@totallynotdavid/downloader", () => ({
  ...core,
  listInstagramPosts: (_: string, options: core.ListPostsOptions) => {
    events.push(`page ${options.cursor ?? "first"}`);
    return listing(options);
  },
  listInstagramSaved: (account: string, options: core.ListPostsOptions) => {
    const session = options.cookies?.["sessionid"] ?? "none";
    events.push(`saved ${account} ${options.cursor ?? "first"} ${session}`);
    return listing(options);
  },
  listFacebookPosts: (account: string, options: core.ListPostsOptions) => {
    events.push(`facebook ${account} ${options.cursor ?? "first"}`);
    return listing(options);
  },
  resolve: async (url: string): Promise<core.MediaResult> => {
    const shortcode = url.split("/").at(-2);
    events.push(`resolve ${shortcode}`);
    if (shortcode === "b")
      throw new core.ParseError("no media in b", "instagram");
    if (shortcode === "l") throw new core.NetworkError("sign in first", 401);
    // "r" points at a CDN URL that refuses the download.
    const media = shortcode === "r" ? `${base}/denied?sig=secret` : base;
    return {
      urls: [{ type: "image", url: media, filename: `${shortcode}.jpg` }],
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
  events = [];
});

// Two pages: a and b, then c.
function two_pages() {
  listing = async ({ cursor }) =>
    cursor
      ? { posts: posts.slice(2) }
      : { posts: posts.slice(0, 2), cursor: "p2" };
}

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

  test("--all downloads a page before it lists the next", async () => {
    two_pages();
    const { code } = await run("@acct", "--all", "-o", out);
    expect(code).toBe(1);
    expect(events).toEqual([
      "page first",
      "resolve a",
      "resolve b",
      "page p2",
      "resolve c",
    ]);
    expect((await readdir(out)).toSorted()).toEqual(["a.jpg", "c.jpg"]);
  });

  test("--limit lists no page past the posts it needs", async () => {
    two_pages();
    const { code, envelope } = await run("@acct", "--limit", "1", "-o", out);
    expect(code).toBe(0);
    expect(events).toEqual(["page first", "resolve a"]);
    expect(envelope.data).toHaveLength(1);
  });

  test("--type and --author page past posts that do not match", async () => {
    const [a, b, c] = posts as [core.Post, core.Post, core.Post];
    listing = async ({ cursor }) =>
      cursor
        ? { posts: [{ ...c, type: "video" }] }
        : {
            posts: [a, { ...b, type: "video", author: "other" }],
            cursor: "p2",
          };
    const { code, envelope } = await run(
      "@acct",
      "--type",
      "video",
      "--author",
      "@Acct",
      "--limit",
      "1",
      "-o",
      out,
    );
    expect(code).toBe(0);
    expect(events).toEqual(["page first", "page p2", "resolve c"]);
    expect(envelope.data.map((s: { url: string }) => s.url)).toEqual([
      "https://www.instagram.com/p/c/",
    ]);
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

describe("downloader <saved posts URL>", () => {
  const saved_url = "https://www.instagram.com/acct/saved/all-posts/";

  test("lists every page with the saved session from the first request", async () => {
    await Bun.write(
      join(config, "auth.json"),
      JSON.stringify({ instagram: { cookies: { sessionid: "s" } } }),
    );
    two_pages();
    const { code, envelope } = await run(saved_url, "--all", "-o", out);
    expect(code).toBe(1);
    expect(events).toEqual([
      "saved acct first s",
      "resolve a",
      "resolve b",
      "saved acct p2 s",
      "resolve c",
    ]);
    expect(envelope.meta.user).toBe("acct");
  });

  test("a resolved post skips resolve and --metadata records it", async () => {
    await Bun.write(
      join(config, "auth.json"),
      JSON.stringify({ instagram: { cookies: { sessionid: "s" } } }),
    );
    const meta = {
      title: "hi",
      author: "acct",
      platform: "instagram",
      thumbnail: `${base}/thumb?sig=x`,
      likes: 7,
    };
    listing = async () => ({
      posts: [
        {
          ...(posts[0] as core.Post),
          resolved: {
            urls: [{ type: "image", url: base, filename: "a.jpg" }],
            headers: {},
            meta,
          },
        },
      ],
    });
    const { code } = await run(saved_url, "--all", "--metadata", "-o", out);
    expect(code).toBe(0);
    expect(events).toEqual(["saved acct first s"]);
    const lines = (await Bun.file(join(out, "posts.jsonl")).text())
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    expect(lines).toEqual([
      {
        url: "https://www.instagram.com/p/a/",
        author: "acct",
        platform: "instagram",
        likes: 7,
        files: ["a.jpg"],
        saved_at: expect.any(String),
      },
    ]);
  });

  test("without a saved session it asks for a login before any request", async () => {
    const { code, envelope } = await run(saved_url, "--list");
    expect(code).toBe(1);
    expect(events).toEqual([]);
    expect(envelope.error).toEqual({
      code: "not_logged_in",
      message: "No Instagram session is saved",
      hint: "Run downloader login.",
    });
  });

  test("a block names the session, not the network", async () => {
    await Bun.write(
      join(config, "auth.json"),
      JSON.stringify({ instagram: { cookies: { sessionid: "s" } } }),
    );
    listing = async () => {
      throw new core.BlockedError("refused", 401);
    };
    const { envelope } = await run(saved_url, "--list");
    expect(envelope.error.code).toBe("session_refused");
  });
});

describe("downloader <facebook page URL>", () => {
  test("a page URL lists the page and names the platform", async () => {
    const { code, envelope } = await run(
      "https://www.facebook.com/natgeo/videos",
      "--list",
    );
    expect(code).toBe(0);
    expect(events).toEqual(["facebook natgeo first"]);
    expect(envelope.meta).toEqual({
      user: "natgeo",
      platform: "facebook",
      more: false,
    });
  });

  test("a block does not switch to the Instagram session", async () => {
    await Bun.write(
      join(config, "auth.json"),
      JSON.stringify({ instagram: { cookies: { sessionid: "s" } } }),
    );
    listing = async () => {
      throw new core.BlockedError("refused", 401);
    };
    const { code, envelope } = await run("facebook.com/natgeo", "--list");
    expect(code).toBe(1);
    expect(events).toEqual(["facebook natgeo first"]);
    expect(envelope.error.code).not.toBe("session_refused");
  });

  test("a post URL downloads the post instead of listing", async () => {
    const { code } = await run(
      "https://www.facebook.com/natgeo/posts/123/",
      "-o",
      out,
    );
    expect(code).toBe(0);
    expect(events).toEqual(["resolve 123"]);
  });
});

const url = (shortcode: string) => `https://www.instagram.com/p/${shortcode}/`;

// Replaces stdin for one run, the way a shell pipe would.
async function run_piped(input: string, ...args: string[]) {
  const stdin = Object.getOwnPropertyDescriptor(process, "stdin");
  Object.defineProperty(process, "stdin", {
    value: Readable.from([input]),
    configurable: true,
  });
  try {
    return await run(...args);
  } finally {
    if (stdin) Object.defineProperty(process, "stdin", stdin);
  }
}

describe("downloader <url>...", () => {
  test("several URLs download past a failed one", async () => {
    const { code, envelope } = await run(
      url("a"),
      url("b"),
      url("c"),
      "-o",
      out,
    );
    expect(code).toBe(1);
    expect((await readdir(out)).toSorted()).toEqual(["a.jpg", "c.jpg"]);
    expect(envelope.data).toHaveLength(2);
    expect(envelope.meta.failed).toEqual([
      { url: url("b"), code: "parse", message: "[instagram] no media in b" },
    ]);
  });

  test("- reads URLs from stdin and skips blank and # lines", async () => {
    const { code, envelope } = await run_piped(
      `${url("a")}\n\n# later\n  ${url("c")}  \n`,
      "-",
      "-o",
      out,
    );
    expect(code).toBe(0);
    expect(events).toEqual(["resolve a", "resolve c"]);
    expect(envelope.data).toHaveLength(2);
  });

  test("- with nothing on stdin is a usage error", async () => {
    const { code, envelope } = await run_piped("\n", "-");
    expect(code).toBe(2);
    expect(envelope.error.code).toBe("usage");
  });

  test("one URL that fails keeps its error envelope", async () => {
    const { code, envelope } = await run(url("b"), "-o", out);
    expect(code).toBe(1);
    expect(envelope.error.code).toBe("parse");
  });

  test("a refused download names the host and not the signed URL", async () => {
    const { code, envelope } = await run(url("r"), "-o", out);
    expect(code).toBe(1);
    expect(envelope.error).toEqual({
      code: "refused",
      message: `HTTP 403 from localhost:${server.port}`,
      hint: expect.stringContaining("another network"),
    });
  });

  test("a post behind a login keeps the extractor's message alone", async () => {
    const { code, envelope } = await run(url("l"), "-o", out);
    expect(code).toBe(1);
    expect(envelope.error).toEqual({
      code: "login_required",
      message: "sign in first",
    });
  });

  test("--debug logs each request without its query", async () => {
    const lines: string[] = [];
    const write = process.stderr.write;
    process.stderr.write = ((chunk: string) => {
      lines.push(chunk);
      return true;
    }) as typeof process.stderr.write;
    try {
      await run(url("r"), "-o", out, "--debug");
    } finally {
      process.stderr.write = write;
    }
    expect(lines.join("")).toContain(
      `[debug] GET localhost:${server.port}/denied -> 403`,
    );
    expect(lines.join("")).not.toContain("secret");
  });
});
