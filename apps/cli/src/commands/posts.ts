import { resolve as resolve_path } from "node:path";
import { checkbox } from "@inquirer/prompts";
import type { Post } from "@totallynotdavid/downloader";
import {
  type Account,
  account,
  Pager,
} from "@totallynotdavid/downloader-shared";
import { type CommandSpec, parse, UsageError } from "../args.ts";
import { report, save_batch } from "../batch.ts";
import { color, data, interactive, json_ok, log, spin } from "../output.ts";
import { METADATA_FLAG, OUT_FLAG } from "./get.ts";

export const posts_spec: CommandSpec = {
  name: "posts",
  usage: "<@user | profile URL>",
  description:
    "List an Instagram or Facebook account's posts and download the ones you pick.",
  flags: [
    OUT_FLAG,
    METADATA_FLAG,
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
    {
      name: "type",
      type: "string",
      arg: "kinds",
      description: "Keep only these kinds of post: photo, video, album",
    },
    {
      name: "author",
      type: "string",
      arg: "users",
      description: "Keep only posts by these accounts (a,b)",
    },
  ],
  examples: [
    "downloader @natgeo",
    "downloader @natgeo --limit 5 -o natgeo",
    "downloader @natgeo --list",
    "downloader @natgeo --pick 1,4-6",
    "downloader https://www.instagram.com/<you>/saved/ --all --type video",
    "downloader https://www.facebook.com/natgeo --limit 5",
  ],
};

const LOAD_MORE = -1;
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

// The picker's words for a post's type.
const KINDS = { image: "photo", video: "video", carousel: "album" } as const;

function names(flag: string, value: string): string[] {
  const list = value
    .split(",")
    .map((name) => name.trim().replace(/^@/, "").toLowerCase())
    .filter(Boolean);
  if (!list.length) throw new UsageError(`--${flag} needs at least one value`);
  return list;
}

// The posts --type and --author keep; every post when neither is given.
export function post_filter(
  flags: Record<string, string | boolean | undefined>,
): (post: Post) => boolean {
  const kinds =
    flags["type"] === undefined
      ? undefined
      : names("type", String(flags["type"]));
  const known: string[] = Object.values(KINDS);
  const unknown = kinds?.find((kind) => !known.includes(kind));
  if (unknown) {
    throw new UsageError(
      `Unknown --type "${unknown}"`,
      "Use photo, video or album.",
    );
  }
  const authors =
    flags["author"] === undefined
      ? undefined
      : names("author", String(flags["author"]));
  return (post) =>
    (!kinds || kinds.includes(KINDS[post.type])) &&
    (!authors || authors.includes(post.author.toLowerCase()));
}

function label(post: Post): string {
  const kind = KINDS[post.type];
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
        message: `Posts from ${pager.account.name}`,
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
          `${pager.account.name} has only ${pager.posts.length} posts; no post ${missing[0]}`,
        );
      }
      return choice.numbers.map((n) => pager.posts[n - 1] as Post);
    }
    case "list":
      return [];
  }
}

function envelope(target: Account) {
  return { user: target.handle, platform: target.platform };
}

function print_list(pager: Pager, json: boolean): void {
  if (json) {
    json_ok(pager.posts, { ...envelope(pager.account), more: !pager.done });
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
  const target = positionals[0] ? account(positionals[0]) : undefined;
  if (!target?.handle || positionals.length > 1) {
    throw new UsageError(
      "Give exactly one account, such as @natgeo or https://www.facebook.com/natgeo",
    );
  }
  const choice = selection(flags);
  const dir = resolve_path(String(flags["out"] ?? "."));
  const pager = new Pager(target, post_filter(flags));

  const spinner = spin(`Loading posts from ${target.name}`);
  await pager.more().finally(() => spinner.stop());
  if (choice.kind === "list") {
    print_list(pager, Boolean(flags["json"]));
    return 0;
  }

  const posts = await choose(pager, choice);
  const batch = await save_batch(posts, dir, {
    total: () => progress_total(posts, pager, choice),
    cookies: () => pager.cookies,
    metadata: Boolean(flags["metadata"]),
  });
  if (batch.tried === 0) {
    log("No posts selected.");
    if (flags["json"]) json_ok([], envelope(target));
    return 0;
  }
  const code = report(batch, dir);
  if (flags["json"]) {
    json_ok(batch.saved, { ...envelope(target), failed: batch.failed });
  }
  return code;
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
