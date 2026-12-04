import { afterAll, expect, test } from "bun:test";
import { appendFile, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  history_key,
  read_history,
  remember,
  saved_posts,
} from "../src/history.ts";

const dir = await mkdtemp(join(tmpdir(), "downloader-history-"));
process.env["DOWNLOADER_CONFIG_DIR"] = join(dir, "config");

afterAll(() => rm(dir, { recursive: true, force: true }));

test("one post's URL spellings share a key", () => {
  const key = history_key("https://www.instagram.com/p/ABC/");
  expect(history_key("https://instagram.com/p/ABC?igsh=x")).toBe(key);
  expect(history_key("https://m.instagram.com/p/ABC/#c")).toBe(key);
  expect(history_key("https://www.instagram.com/p/ABD/")).not.toBe(key);
});

test("a post is saved while its files exist, judged by its newest entry", async () => {
  const kept = join(dir, "kept.jpg");
  const gone = join(dir, "gone.jpg");
  await writeFile(kept, "x");
  await remember("https://www.instagram.com/p/KEPT/", [kept]);
  await remember("https://www.instagram.com/p/GONE/", [kept]);
  await remember("https://www.instagram.com/p/GONE/", [gone]);
  await appendFile(join(dir, "config", "history.jsonl"), '{"url":"cut');

  const history = await read_history();
  expect(history.map((e) => e.url)).toEqual([
    "https://www.instagram.com/p/GONE/",
    "https://www.instagram.com/p/GONE/",
    "https://www.instagram.com/p/KEPT/",
  ]);

  const saved = await saved_posts();
  expect([...saved.keys()]).toEqual(["instagram.com/p/KEPT"]);
});
