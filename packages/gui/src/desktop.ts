import { spawn } from "node:child_process";
import { dirname } from "node:path";

type Launch = { cmd: string; args: string[]; verbatim?: boolean };

// Opens url as an app window (no tabs or address bar) in a Chromium browser,
// else in the default browser. Every launcher here is a binary its vendor
// signs, which is what Smart App Control lets run.
export async function open_window(url: string): Promise<boolean> {
  for (const launch of window_launchers(url)) {
    if (await run(launch)) return true;
  }
  return false;
}

function window_launchers(url: string): Launch[] {
  const app = `--app=${url}`;
  switch (process.platform) {
    case "win32":
      // start resolves msedge through App Paths, which Windows 10 and 11
      // register with Edge. The URL holds no cmd metacharacters.
      return [
        {
          cmd: "cmd.exe",
          args: ["/d", "/s", "/c", `start "" msedge ${app}`],
          verbatim: true,
        },
        {
          cmd: "cmd.exe",
          args: ["/d", "/s", "/c", `start "" ${url}`],
          verbatim: true,
        },
      ];
    case "darwin":
      return [
        { cmd: "open", args: ["-na", "Google Chrome", "--args", app] },
        { cmd: "open", args: ["-na", "Microsoft Edge", "--args", app] },
        { cmd: "open", args: [url] },
      ];
    default:
      return [
        ...[
          "chromium",
          "chromium-browser",
          "google-chrome",
          "microsoft-edge",
        ].map((cmd) => ({ cmd, args: [app] })),
        { cmd: "xdg-open", args: [url] },
      ];
  }
}

// Shows a saved file in the platform's file manager.
export function reveal(path: string): void {
  switch (process.platform) {
    case "win32":
      void run({
        cmd: "explorer.exe",
        args: [`/select,"${path}"`],
        verbatim: true,
      });
      return;
    case "darwin":
      void run({ cmd: "open", args: ["-R", path] });
      return;
    default:
      void run({ cmd: "xdg-open", args: [dirname(path)] });
  }
}

// True once the program started and, if it exits within a second, exited 0.
// open and cmd exit at once with the launch's result; a browser keeps running.
function run({ cmd, args, verbatim }: Launch): Promise<boolean> {
  return new Promise((done) => {
    const child = spawn(cmd, args, {
      detached: true,
      stdio: "ignore",
      windowsVerbatimArguments: verbatim ?? false,
    });
    child.on("error", () => done(false));
    child.on("exit", (code) => done(code === 0));
    child.on("spawn", () => {
      child.unref();
      setTimeout(() => done(true), 1000).unref();
    });
  });
}
