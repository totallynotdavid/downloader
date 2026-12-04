import { type CommandSpec, parse } from "../args.ts";
import { create_engine } from "../serve/engine.ts";
import { serve_stdio } from "../serve/stdio.ts";

export const serve_spec: CommandSpec = {
  name: "serve",
  usage: "serve",
  description:
    "Answer JSON-line requests on stdin, for the desktop app. It runs until stdin closes.",
  flags: [],
  examples: ["downloader serve"],
};

export async function run_serve(argv: string[]): Promise<number> {
  parse(serve_spec, argv);
  await serve_stdio(create_engine, process.stdin, process.stdout);
  return 0;
}
