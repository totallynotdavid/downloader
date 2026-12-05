import {
  type Comment,
  type CommentPage,
  listInstagramComments,
  listInstagramReplies,
} from "@totallynotdavid/downloader";
import {
  required_cookies,
  session_refused,
} from "@totallynotdavid/downloader-shared";
import { type CommandSpec, parse, UsageError } from "../args.ts";
import { data, json_ok, spin } from "../output.ts";

export const comments_spec: CommandSpec = {
  name: "comments",
  usage: "comments <instagram post URL> [options]",
  description:
    "Print a post's comments. Needs the saved session from downloader login.",
  flags: [
    {
      name: "replies",
      type: "boolean",
      description: "Read the replies to each comment too",
    },
    {
      name: "limit",
      type: "string",
      arg: "n",
      description: "Stop after n top-level comments",
    },
  ],
  examples: [
    "downloader comments https://www.instagram.com/p/Df147tCiAyB/",
    "downloader comments https://www.instagram.com/p/Df147tCiAyB/ --replies --json > comments.json",
  ],
};

type Lister = (cursor: string | undefined) => Promise<CommentPage>;

// Reads pages until the listing ends or max comments are read.
async function read_all(list: Lister, max = Infinity): Promise<Comment[]> {
  const comments: Comment[] = [];
  let cursor: string | undefined;
  do {
    const page = await list(cursor);
    comments.push(...page.comments);
    cursor = page.cursor;
  } while (cursor && comments.length < max);
  return comments.slice(0, max);
}

function read(list: Lister, max?: number): Promise<Comment[]> {
  return read_all(list, max).catch(session_refused);
}

function post_url(target: string | undefined): string {
  const url = target ? URL.parse(target) : null;
  const host = url?.hostname.replace(/^(www|m)\./, "");
  if (
    host !== "instagram.com" ||
    !/\/(p|reel|tv)\//.test(url?.pathname ?? "")
  ) {
    throw new UsageError(
      "Give an Instagram post URL",
      "Comments are read from instagram.com/p/<code>/ or /reel/<code>/ URLs.",
    );
  }
  return target as string;
}

function limit(value: string | boolean | undefined): number {
  if (value === undefined) return Infinity;
  const count = Number(value);
  if (!Number.isInteger(count) || count < 1) {
    throw new UsageError("--limit takes a positive whole number");
  }
  return count;
}

function print(comment: Comment) {
  const line = comment.text.replace(/\s*\n\s*/g, " ");
  data(`${comment.parent ? "  ↳ " : ""}@${comment.author}: ${line}`);
}

export async function run_comments(argv: string[]): Promise<number> {
  const { flags, positionals } = parse(comments_spec, argv);
  if (positionals.length > 1) throw new UsageError("Give one post URL");
  const url = post_url(positionals[0]);
  const max = limit(flags["limit"]);
  const cookies = await required_cookies();
  const options = (cursor: string | undefined) => ({
    cookies,
    ...(cursor ? { cursor } : {}),
  });

  const spinner = spin("Reading comments");
  let comments: Comment[];
  try {
    const top = await read((c) => listInstagramComments(url, options(c)), max);
    comments = [];
    for (const comment of top) {
      comments.push(comment);
      if (!flags["replies"] || comment.replies === 0) continue;
      spinner.text(`Reading replies (${comments.length} comments)`);
      comments.push(
        ...(await read((c) =>
          listInstagramReplies(url, comment.id, options(c)),
        )),
      );
    }
  } finally {
    spinner.stop();
  }

  if (flags["json"]) json_ok(comments, { url, count: comments.length });
  else comments.forEach(print);
  return 0;
}
