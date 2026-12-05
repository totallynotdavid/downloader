import { afterAll, beforeEach, describe, expect, mock, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as core from "@totallynotdavid/downloader";

const POST = "https://www.instagram.com/p/BA/";
// Requests in call order: "comments <cursor>" or "replies <id> <cursor>".
let events: string[] = [];
let blocked = false;

function comment(id: string, replies = 0, parent?: string): core.Comment {
  return {
    id,
    author: "ana",
    text: `hi\n${id}`,
    timestamp: 1700,
    likes: 0,
    replies,
    ...(parent ? { parent } : {}),
  };
}

mock.module("@totallynotdavid/downloader", () => ({
  ...core,
  listInstagramComments: async (
    _: string,
    options: core.ListCommentsOptions,
  ): Promise<core.CommentPage> => {
    events.push(`comments ${options.cursor ?? "first"}`);
    if (blocked) throw new core.BlockedError("refused", 401);
    return options.cursor
      ? { comments: [comment("3")] }
      : { comments: [comment("1", 2), comment("2")], cursor: "c2" };
  },
  listInstagramReplies: async (
    _: string,
    id: string,
    options: core.ListCommentsOptions,
  ): Promise<core.CommentPage> => {
    events.push(`replies ${id} ${options.cursor ?? "first"}`);
    return options.cursor
      ? { comments: [comment("12", 0, id)] }
      : { comments: [comment("11", 0, id)], cursor: "r2" };
  },
}));

const { main } = await import("../src/main.ts");

const root = await mkdtemp(join(tmpdir(), "downloader-comments-"));
process.env["DOWNLOADER_CONFIG_DIR"] = root;

afterAll(() => rm(root, { recursive: true, force: true }));

beforeEach(async () => {
  events = [];
  blocked = false;
  await Bun.write(
    join(root, "auth.json"),
    JSON.stringify({ instagram: { cookies: { sessionid: "s" } } }),
  );
});

async function run(...args: string[]) {
  const lines: string[] = [];
  const write = process.stdout.write;
  process.stdout.write = ((chunk: string) => {
    lines.push(chunk);
    return true;
  }) as typeof process.stdout.write;
  try {
    const code = await main(args);
    return { code, out: lines.join("") };
  } finally {
    process.stdout.write = write;
  }
}

describe("downloader comments", () => {
  test("prints every page of comments, one line each", async () => {
    const { code, out } = await run("comments", POST);
    expect(code).toBe(0);
    expect(out).toBe("@ana: hi 1\n@ana: hi 2\n@ana: hi 3\n");
    expect(events).toEqual(["comments first", "comments c2"]);
  });

  test("--replies reads each answered comment's replies after it", async () => {
    const { out } = await run("comments", POST, "--replies", "--json");
    const ids = JSON.parse(out).data.map((c: core.Comment) => c.id);
    expect(ids).toEqual(["1", "11", "12", "2", "3"]);
    expect(events).toEqual([
      "comments first",
      "comments c2",
      "replies 1 first",
      "replies 1 r2",
    ]);
  });

  test("--limit stops reading pages once it has enough", async () => {
    const { out } = await run("comments", POST, "--limit", "2", "--json");
    expect(JSON.parse(out).data).toHaveLength(2);
    expect(events).toEqual(["comments first"]);
  });

  test("a URL that is not an Instagram post is a usage error", async () => {
    const { code } = await run("comments", "https://youtu.be/x", "--json");
    expect(code).toBe(2);
    expect(events).toEqual([]);
  });

  test("a block names the saved session", async () => {
    blocked = true;
    const { code, out } = await run("comments", POST, "--json");
    expect(code).toBe(1);
    expect(JSON.parse(out).error.code).toBe("session_refused");
  });

  test("no saved session fails before any request", async () => {
    await rm(join(root, "auth.json"));
    const { code, out } = await run("comments", POST, "--json");
    expect(code).toBe(1);
    expect(JSON.parse(out).error.code).toBe("not_logged_in");
    expect(events).toEqual([]);
  });
});
