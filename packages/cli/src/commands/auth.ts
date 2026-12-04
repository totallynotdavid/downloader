import { readFile } from "node:fs/promises";
import { password } from "@inquirer/prompts";
import {
  BlockedError,
  getInstagramViewer,
  type InstagramViewer,
} from "@totallynotdavid/downloader";
import { type CommandSpec, parse, UsageError } from "../args.ts";
import { BROWSERS, browser_cookies } from "../browsers.ts";
import { read_auth, write_auth } from "../config.ts";
import { parse_cookies, parse_sessionid } from "../cookies.ts";
import { CliError } from "../errors.ts";
import {
  color,
  data,
  interactive,
  json_ok,
  log,
  spin,
  success,
} from "../output.ts";
import type { Cookies } from "../session.ts";

const PLATFORMS = ["instagram"];

export const login_spec: CommandSpec = {
  name: "login",
  usage: "login [instagram]",
  description:
    "Save an Instagram session. Used only when Instagram refuses anonymous access.",
  flags: [
    {
      name: "cookies",
      type: "string",
      arg: "file",
      description: "Read cookies from a cookies.txt or JSON export",
    },
    {
      name: "browser",
      type: "string",
      arg: "name",
      description: `Read cookies from a signed-in browser: ${BROWSERS.join(", ")}`,
    },
  ],
  examples: [
    "downloader login",
    "downloader login --browser firefox",
    "downloader login --cookies cookies.txt",
    "pbpaste | downloader login",
  ],
};

export const logout_spec: CommandSpec = {
  name: "logout",
  usage: "logout",
  description: "Delete the saved Instagram session.",
  flags: [],
};

export const whoami_spec: CommandSpec = {
  name: "whoami",
  usage: "whoami",
  description: "Show the account of the saved Instagram session.",
  flags: [],
};

function check_platform(positionals: string[]): void {
  const platform = positionals[0];
  if (positionals.length > 1 || (platform && !PLATFORMS.includes(platform))) {
    throw new UsageError(
      `Login supports ${PLATFORMS.join(", ")} only`,
      "Run downloader login instagram.",
    );
  }
}

const STEPS = [
  "Open https://www.instagram.com in your browser and sign in.",
  "Open the developer tools (F12) and go to Application › Cookies (Storage › Cookies in Firefox).",
  "Select https://www.instagram.com and copy the value of the sessionid cookie.",
];

async function read_stdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString("utf8");
}

async function ask_cookies(file: string | undefined): Promise<Cookies> {
  if (file) {
    const cookies = parse_cookies(await readFile(file, "utf8"));
    if (!cookies["sessionid"]) {
      throw new CliError(
        "no_session",
        `${file} has no Instagram sessionid cookie`,
        "Export the cookies while signed in to instagram.com.",
      );
    }
    return cookies;
  }
  let raw: string;
  if (interactive()) {
    log("");
    for (const [i, step] of STEPS.entries()) {
      log(`  ${color.dim(`${i + 1}.`)} ${step}`);
    }
    log("");
    log(
      color.dim(
        `  Or let downloader read it: downloader login --browser ${BROWSERS[0]}`,
      ),
    );
    log("");
    raw = await password(
      { message: "Paste the sessionid", mask: true },
      { output: process.stderr },
    );
  } else if (!process.stdin.isTTY) {
    raw = await read_stdin();
  } else {
    throw new UsageError(
      "No terminal to prompt in",
      "Pipe the sessionid on stdin or pass --cookies <file>.",
    );
  }
  const sessionid = parse_sessionid(raw);
  if (!sessionid) throw new UsageError("The sessionid is empty");
  return { sessionid };
}

// A refusal here means the cookies are bad, not that the network is blocked,
// so it gets its own message instead of the generic block hint.
async function check_session(
  cookies: Cookies,
  refused: string,
): Promise<InstagramViewer> {
  const spinner = spin("Checking the session with Instagram");
  try {
    return await getInstagramViewer({ cookies });
  } catch (e) {
    if (!(e instanceof BlockedError)) throw e;
    throw new CliError(
      "session_invalid",
      refused,
      "Sign in to instagram.com again, then run downloader login.",
    );
  } finally {
    spinner.stop();
  }
}

export async function run_login(argv: string[]): Promise<number> {
  const { flags, positionals } = parse(login_spec, argv);
  check_platform(positionals);
  const file =
    flags["cookies"] === undefined ? undefined : String(flags["cookies"]);
  const browser =
    flags["browser"] === undefined ? undefined : String(flags["browser"]);
  if (file && browser) {
    throw new UsageError("Pass --cookies or --browser, not both");
  }
  const cookies = browser
    ? await browser_cookies(browser)
    : await ask_cookies(file);

  const viewer = await check_session(cookies, "That session is not signed in");
  const auth = await read_auth();
  auth.instagram = {
    cookies,
    username: viewer.username,
    saved_at: new Date().toISOString(),
  };
  await write_auth(auth);
  success(`Logged in to Instagram as ${color.bold(`@${viewer.username}`)}`);
  if (flags["json"]) {
    json_ok({ platform: "instagram", username: viewer.username });
  }
  return 0;
}

export async function run_logout(argv: string[]): Promise<number> {
  const { flags } = parse(logout_spec, argv);
  const auth = await read_auth();
  const had = Boolean(auth.instagram);
  delete auth.instagram;
  await write_auth(auth);
  log(had ? "Logged out of Instagram." : "No Instagram session was saved.");
  if (flags["json"]) json_ok({ platform: "instagram", removed: had });
  return 0;
}

export async function run_whoami(argv: string[]): Promise<number> {
  const { flags } = parse(whoami_spec, argv);
  const session = (await read_auth()).instagram;
  if (!session) {
    throw new CliError(
      "not_logged_in",
      "No Instagram session is saved",
      "Run downloader login.",
    );
  }
  const viewer = await check_session(
    session.cookies,
    "The saved Instagram session has expired",
  );
  if (flags["json"]) json_ok({ platform: "instagram", ...viewer });
  else data(`@${viewer.username}`);
  return 0;
}
