import { resolve as resolve_path } from "node:path";
import { type CommandSpec, parse, UsageError } from "../args.ts";
import { resolve_url, save_media } from "../fetch-media.ts";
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
  usage: "<url>",
  description: "Download the media of one post.",
  flags: [OUT_FLAG],
  examples: [
    "downloader https://www.instagram.com/p/C9QHtY2Pbor/",
    "downloader https://youtu.be/dQw4w9WgXcQ -o videos",
  ],
};

export async function run_get(argv: string[]): Promise<number> {
  const { flags, positionals } = parse(get_spec, argv);
  const url = positionals[0];
  if (!url || positionals.length > 1) {
    throw new UsageError("Give exactly one URL");
  }
  const dir = resolve_path(String(flags["out"] ?? "."));

  const spinner = spin("Resolving");
  const { media, cookies } = await resolve_url(url).finally(() =>
    spinner.stop(),
  );
  const saved = await save_media(url, media, dir, cookies);
  if (flags["json"]) json_ok(saved, { platform: media.meta.platform });
  return 0;
}
