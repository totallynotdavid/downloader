import { resolve as resolve_path } from "node:path";
import { start_gui } from "@totallynotdavid/downloader-gui";
import { type CommandSpec, parse } from "../args.ts";
import { data, json_ok, log, warn } from "../output.ts";
import { OUT_FLAG } from "./get.ts";

export const gui_spec: CommandSpec = {
  name: "gui",
  usage: "gui [options]",
  description:
    "Open the downloader in a browser window. It runs until the window closes.",
  flags: [
    OUT_FLAG,
    {
      name: "no-open",
      type: "boolean",
      description: "Print the address without opening a window",
    },
  ],
  examples: ["downloader gui", "downloader gui -o ~/Downloads"],
};

export async function run_gui(argv: string[]): Promise<number> {
  const { flags } = parse(gui_spec, argv);
  const gui = await start_gui({
    folder: resolve_path(String(flags["out"] ?? ".")),
    open: !flags["no-open"],
  });
  if (flags["json"]) json_ok({ url: gui.url });
  else data(gui.url);
  if (!flags["no-open"] && !gui.opened) {
    warn("Could not open a browser window. Open the address above.");
  }
  log("Close the window to quit.");
  await gui.closed;
  return 0;
}
