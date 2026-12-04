import { create_app } from "./app.ts";
import { open_window } from "./desktop.ts";
import { type Gui, serve } from "./server.ts";

export type { Gui } from "./server.ts";

export type GuiOptions = {
  // The folder downloads go to until the page picks another.
  folder: string;
  // Open the page in an app window. False only prints the URL.
  open?: boolean;
  idle_ms?: number;
  first_ms?: number;
};

export type Started = Gui & { opened: boolean };

// Starts the local server behind the GUI and opens its page.
export async function start_gui(options: GuiOptions): Promise<Started> {
  const gui = await serve({
    app: (emit) => create_app(emit, options.folder),
    idle_ms: options.idle_ms ?? 10_000,
    first_ms: options.first_ms ?? 120_000,
  });
  const opened = options.open === false ? false : await open_window(gui.url);
  return { ...gui, opened };
}
