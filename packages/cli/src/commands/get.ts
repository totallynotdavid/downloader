import { resolve as resolve_path } from "node:path";
import { createInterface } from "node:readline";
import { type CommandSpec, parse, UsageError } from "../args.ts";
import { report, save_batch } from "../batch.ts";
import { saved_posts } from "@totallynotdavid/downloader-shared";
import { already_saved, resolve_url, save_media } from "../fetch-media.ts";
import { json_ok, spin } from "../output.ts";

export const OUT_FLAG = {
  name: "out",
  short: "o",
  type: "string",
  arg: "dir",
  description: "Directory to save files in (default: current directory)",
} as const;

export const get_spec: CommandSpec = {
  name: "get",
  usage: "<url...>",
  description:
    "Download the media of posts. - reads URLs from stdin, one per line.",
  flags: [OUT_FLAG],
  examples: [
    "downloader https://www.instagram.com/p/C9QHtY2Pbor/",
    "downloader https://youtu.be/dQw4w9WgXcQ -o videos",
    "downloader - < urls.txt",
  ],
};

// Lines of stdin as they arrive, so a slow producer upstream does not hold
// back the first download. Blank lines and # comments are skipped.
async function* stdin_urls(): AsyncGenerator<string> {
  for await (const line of createInterface({ input: process.stdin })) {
    const url = line.trim();
    if (url && !url.startsWith("#")) yield url;
  }
}

async function* expand(args: string[]): AsyncGenerator<string> {
  for (const arg of args) {
    if (arg === "-") yield* stdin_urls();
    else yield arg;
  }
}

export async function run_get(argv: string[]): Promise<number> {
  const { flags, positionals } = parse(get_spec, argv);
  if (positionals.length === 0) throw new UsageError("Give a URL");
  if (positionals.filter((arg) => arg === "-").length > 1) {
    throw new UsageError("Give - once");
  }
  const dir = resolve_path(String(flags["out"] ?? "."));
  const json = Boolean(flags["json"]);
  const [first] = positionals;
  if (positionals.length === 1 && first !== "-") {
    return get_one(first as string, dir, json);
  }

  const piped = positionals.includes("-");
  const batch = await save_batch(expand(positionals), dir, {
    total: () => (piped ? undefined : positionals.length),
  });
  if (batch.tried === 0) throw new UsageError("No URLs on stdin");
  const code = report(batch, dir);
  if (json) json_ok(batch.saved, { failed: batch.failed });
  return code;
}

// One URL keeps the plain envelope: its failure is the command's error.
async function get_one(url: string, dir: string, json: boolean) {
  const kept = await already_saved(url, dir, await saved_posts());
  if (kept) {
    if (json) json_ok(kept);
    return 0;
  }
  const spinner = spin("Resolving");
  const { media, cookies } = await resolve_url(url).finally(() =>
    spinner.stop(),
  );
  const saved = await save_media(url, media, dir, cookies);
  if (json) json_ok(saved, { platform: media.meta.platform });
  return 0;
}
