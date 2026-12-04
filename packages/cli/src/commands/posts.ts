import { resolve as resolve_path } from "node:path";
import { checkbox } from "@inquirer/prompts";
import type { Post } from "@totallynotdavid/downloader";
import { type CommandSpec, parse, UsageError } from "../args.ts";
import { describe } from "../errors.ts";
import { resolve_url, type Saved, save_media } from "../fetch-media.ts";
import {
  color,
  data,
  interactive,
  json_ok,
  log,
  spin,
  success,
  warn,
} from "../output.ts";
import { Pager } from "../pager.ts";
import { OUT_FLAG } from "./get.ts";

export const posts_spec: CommandSpec = {
  name: "posts",
  usage: "@<user>",
  description:
    "List an Instagram account's posts and download the ones you pick.",
  flags: [
    OUT_FLAG,
    { name: "all", type: "boolean", description: "Download every post" },
    {
      name: "limit",
      type: "string",
      arg: "n",
      description: "Download the newest n posts",
    },
    {
      name: "pick",
      type: "string",
      arg: "list",
      description: "Download posts by number, as in --list (1,3,5-8)",
    },
    {
      name: "list",
      type: "boolean",
      description: "Print the newest posts with their numbers and exit",
    },
  ],
  examples: [
    "downloader @natgeo",
    "downloader @natgeo --limit 5 -o natgeo",
    "downloader @natgeo --list",
    "downloader @natgeo --pick 1,4-6",
  ],
};

const LOAD_MORE = -1;

// Failures every later post would hit too. Any other failure belongs to its
// post, and the batch moves on to the next one.
const STOPS_BATCH = new Set([
  "cancelled",
  "blocked",
  "session_refused",
  "rate_limited",
]);

type Failed = { url: string; code: string; message: string };
const CAPTION_WIDTH = 60;

type Selection =
  | { kind: "prompt" }
  | { kind: "list" }
  | { kind: "all" }
  | { kind: "limit"; count: number }
  | { kind: "pick"; numbers: number[] };

export function parse_pick(list: string): number[] {
  const numbers = new Set<number>();
  for (const part of list.split(",")) {
    const range = part.trim().match(/^(\d+)(?:-(\d+))?$/);
    const start = Number(range?.[1]);
    const end = Number(range?.[2] ?? range?.[1]);
    if (!range || start < 1 || end < start) {
      throw new UsageError(
        `Invalid --pick entry "${part.trim()}"`,
        "Use numbers and ranges from --list, such as 1,3,5-8.",
      );
    }
    for (let n = start; n <= end; n++) numbers.add(n);
  }
  return [...numbers].toSorted((a, b) => a - b);
}

function selection(
  flags: Record<string, string | boolean | undefined>,
): Selection {
  const chosen = ["all", "limit", "pick", "list"].filter(
    (name) => flags[name] !== undefined,
  );
  if (chosen.length > 1) {
    throw new UsageError(
      `--${chosen[0]} and --${chosen[1]} cannot be used together`,
    );
  }
  if (flags["list"]) return { kind: "list" };
  if (flags["all"]) return { kind: "all" };
  if (flags["limit"] !== undefined) {
    const count = Number(flags["limit"]);
    if (!Number.isInteger(count) || count < 1) {
      throw new UsageError("--limit takes a positive whole number");
    }
    return { kind: "limit", count };
  }
  if (flags["pick"] !== undefined) {
    return { kind: "pick", numbers: parse_pick(String(flags["pick"])) };
  }
  if (!interactive()) {
    throw new UsageError(
      "Choose posts with --all, --limit <n> or --pick <list>",
      "Run with --list to see the numbers. A terminal gets a picker instead.",
    );
  }
  return { kind: "prompt" };
}

function label(post: Post): string {
  const kind = { image: "photo", video: "video", carousel: "album" }[post.type];
  const caption = (post.caption ?? "").split("\n")[0]?.trim() ?? "";
  const short =
    caption.length > CAPTION_WIDTH
      ? `${caption.slice(0, CAPTION_WIDTH - 1)}…`
      : caption;
  return `${kind.padEnd(5)}  ${short || color.dim(post.shortcode)}`;
}

// The picker keeps what was checked when the user asks for more posts, so a
// selection survives any number of "load more" rounds.
async function prompt(pager: Pager): Promise<Post[]> {
  const checked = new Set<number>();
  for (;;) {
    const choices = pager.posts.map((post, i) => ({
      name: label(post),
      value: i,
      checked: checked.has(i),
    }));
    const more = pager.done
      ? []
      : [{ name: color.cyan("Load more posts…"), value: LOAD_MORE }];
    const picked = await checkbox(
      {
        message: `Posts from @${pager.handle}`,
        choices: [...choices, ...more],
        pageSize: 15,
        loop: false,
      },
      { output: process.stderr },
    );
    checked.clear();
    for (const i of picked) if (i !== LOAD_MORE) checked.add(i);
    if (!picked.includes(LOAD_MORE)) break;
    const spinner = spin("Loading more posts");
    await pager.more().finally(() => spinner.stop());
  }
  return [...checked]
    .toSorted((a, b) => a - b)
    .map((i) => pager.posts[i] as Post);
}

// Yields posts as pages arrive, so --all starts downloading before the
// account is fully listed.
async function* stream(pager: Pager, count: number): AsyncGenerator<Post> {
  let next = 0;
  while (next < count) {
    if (next === pager.posts.length) {
      if (pager.done) return;
      await pager.more();
      continue;
    }
    yield pager.posts[next++] as Post;
  }
}

async function choose(
  pager: Pager,
  choice: Selection,
): Promise<AsyncIterable<Post> | Post[]> {
  switch (choice.kind) {
    case "prompt":
      return prompt(pager);
    case "all":
      return stream(pager, Number.POSITIVE_INFINITY);
    case "limit":
      return stream(pager, choice.count);
    case "pick": {
      await pager.fill(Math.max(...choice.numbers));
      const missing = choice.numbers.filter((n) => n > pager.posts.length);
      if (missing.length) {
        throw new UsageError(
          `@${pager.handle} has only ${pager.posts.length} posts; no post ${missing[0]}`,
        );
      }
      return choice.numbers.map((n) => pager.posts[n - 1] as Post);
    }
    case "list":
      return [];
  }
}

function print_list(pager: Pager, json: boolean): void {
  if (json) {
    json_ok(pager.posts, { user: pager.handle, more: !pager.done });
    return;
  }
  const width = String(pager.posts.length).length;
  pager.posts.forEach((post, i) => {
    data(`${String(i + 1).padStart(width)}  ${post.url}  ${label(post)}`);
  });
  if (!pager.done)
    log(color.dim("More posts exist. Use --limit or --pick to reach them."));
}

export async function run_posts(argv: string[]): Promise<number> {
  const { flags, positionals } = parse(posts_spec, argv);
  const handle = positionals[0]?.replace(/^@/, "");
  if (!handle || positionals.length > 1) {
    throw new UsageError("Give exactly one account, such as @natgeo");
  }
  const choice = selection(flags);
  const dir = resolve_path(String(flags["out"] ?? "."));
  const pager = new Pager(handle);

  const spinner = spin(`Loading posts from @${handle}`);
  await pager.more().finally(() => spinner.stop());
  if (choice.kind === "list") {
    print_list(pager, Boolean(flags["json"]));
    return 0;
  }

  const posts = await choose(pager, choice);
  const saved: Saved[] = [];
  const failed: Failed[] = [];
  let i = 0;
  for await (const post of posts) {
    const total = progress_total(posts, pager, choice);
    log(color.dim(`[${++i}${total ? `/${total}` : ""}] ${post.url}`));
    try {
      const { media, cookies } = await resolve_url(post.url, pager.cookies);
      saved.push(await save_media(post.url, media, dir, cookies));
    } catch (e) {
      const { code, message } = describe(e);
      if (STOPS_BATCH.has(code)) throw e;
      warn(`${post.url} failed: ${message}`);
      failed.push({ url: post.url, code, message });
    }
  }
  if (i === 0) {
    log("No posts selected.");
    if (flags["json"]) json_ok([], { user: handle });
    return 0;
  }
  const count = saved.reduce((n, s) => n + s.files.length, 0);
  success(
    `Saved ${count} file${count === 1 ? "" : "s"} from ${plural(saved.length, "post")} to ${dir}`,
  );
  if (failed.length) warn(`${plural(failed.length, "post")} failed`);
  if (flags["json"]) json_ok(saved, { user: handle, failed });
  return failed.length ? 1 : 0;
}

// A streamed selection knows its total only once the account is fully listed
// or a --limit caps it.
function progress_total(
  posts: AsyncIterable<Post> | Post[],
  pager: Pager,
  choice: Selection,
): number | undefined {
  if (Array.isArray(posts)) return posts.length;
  const cap = choice.kind === "limit" ? choice.count : undefined;
  if (pager.done)
    return Math.min(cap ?? pager.posts.length, pager.posts.length);
  return cap;
}

function plural(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}
