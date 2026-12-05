import pkg from "../package.json" with { type: "json" };
import {
  account,
  on_debug,
  read_config,
  write_config,
} from "@totallynotdavid/downloader-shared";
import { type CommandSpec, closest, help, UsageError } from "./args.ts";
import {
  login_spec,
  logout_spec,
  run_login,
  run_logout,
  run_whoami,
  whoami_spec,
} from "./commands/auth.ts";
import { comments_spec, run_comments } from "./commands/comments.ts";
import { get_spec, run_get } from "./commands/get.ts";
import { posts_spec, run_posts } from "./commands/posts.ts";
import { run_serve, serve_spec } from "./commands/serve.ts";
import { describe } from "./errors.ts";
import {
  color,
  data,
  debug,
  debugging,
  error,
  interactive,
  json_error,
  log,
  set_output,
} from "./output.ts";
import { trace_requests } from "./trace.ts";
import { start_update_check } from "./update.ts";

type Command = { spec: CommandSpec; run: (argv: string[]) => Promise<number> };

const NAMED: Record<string, Command> = {
  login: { spec: login_spec, run: run_login },
  logout: { spec: logout_spec, run: run_logout },
  whoami: { spec: whoami_spec, run: run_whoami },
  comments: { spec: comments_spec, run: run_comments },
  serve: { spec: serve_spec, run: run_serve },
};
const GET: Command = { spec: get_spec, run: run_get };
const POSTS: Command = { spec: posts_spec, run: run_posts };

const ROOT: CommandSpec = {
  name: "downloader",
  usage: "<url | @user | profile URL> [options]",
  description: "Download media from Instagram, TikTok, YouTube, X and more.",
  flags: [],
  examples: [
    "downloader https://www.instagram.com/p/Df147tCiAyB/",
    "downloader @natgeo",
    "downloader login",
  ],
};

// Flags that take the next argument as their value, so the search for the
// target skips that value.
const VALUE_FLAGS = new Set(
  [get_spec, posts_spec, login_spec, comments_spec]
    .flatMap((spec) => spec.flags)
    .filter((flag) => flag.type === "string")
    .flatMap((flag) => [
      `--${flag.name}`,
      ...(flag.short ? [`-${flag.short}`] : []),
    ]),
);

function target_index(argv: string[]): number {
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] as string;
    if (arg === "--") return i + 1 < argv.length ? i + 1 : -1;
    if (VALUE_FLAGS.has(arg)) i++;
    else if (arg === "-" || !arg.startsWith("-")) return i;
  }
  return -1;
}

function pick_command(target: string): Command {
  if (account(target)) return POSTS;
  const named = NAMED[target];
  if (named) return named;
  if (target === "-" || /[./]/.test(target)) return GET;
  const guess = closest(target, Object.keys(NAMED));
  throw new UsageError(
    `Unknown command "${target}"`,
    guess
      ? `Did you mean downloader ${guess}?`
      : "Pass a full URL, @user, a profile URL, or a command. Run downloader --help.",
  );
}

function root_help(): string {
  return help(ROOT, [
    get_spec,
    posts_spec,
    comments_spec,
    login_spec,
    logout_spec,
    whoami_spec,
  ]);
}

async function welcome(): Promise<void> {
  if (!interactive()) return;
  const config = await read_config();
  if (config.welcomed) return;
  log("");
  log(`  ${color.bold("Welcome to downloader.")}`);
  log(
    `  Pass a post URL to save its media, or ${color.cyan("@user")} or a Facebook page URL to pick posts from an account.`,
  );
  log(
    `  When Instagram refuses anonymous access, ${color.cyan("downloader login")} saves a session to retry with.`,
  );
  log("");
  await write_config({ ...config, welcomed: true });
}

async function dispatch(argv: string[]): Promise<number> {
  const at = target_index(argv);
  const target = at < 0 ? undefined : (argv[at] as string);
  const wants_help = argv.includes("--help") || argv.includes("-h");
  if (!target) {
    if (argv.includes("--version") || argv.includes("-v")) {
      data(pkg.version);
      return 0;
    }
    process.stderr.write(`${root_help()}\n`);
    return wants_help ? 0 : 2;
  }
  if (target === "help") {
    const topic = argv[at + 1];
    process.stderr.write(
      `${topic ? help(pick_command(topic).spec) : root_help()}\n`,
    );
    return 0;
  }
  const command = pick_command(target);
  if (wants_help) {
    process.stderr.write(`${help(command.spec)}\n`);
    return 0;
  }
  await welcome();
  // A named command consumes its name; a URL or @user stays as a positional.
  const rest = NAMED[target] ? argv.filter((_, i) => i !== at) : argv;
  return command.run(rest);
}

// A person at a terminal sees the update notice; scripts, help and the
// version flag do not.
function wants_update_check(argv: string[]): boolean {
  if (!interactive() || process.env["DOWNLOADER_NO_UPDATE_CHECK"]) return false;
  const quick = ["--help", "-h", "--version", "-v", "help"];
  return argv.length > 0 && !argv.some((arg) => quick.includes(arg));
}

// Returns the exit code: 0 success, 1 failure, 2 usage, 130 cancelled.
export async function main(argv: string[]): Promise<number> {
  set_output({
    json: argv.includes("--json"),
    debug: argv.includes("--debug"),
  });
  on_debug(debug);
  if (debugging()) trace_requests();
  const finish_update_check = wants_update_check(argv)
    ? start_update_check()
    : undefined;
  const code = await run(argv);
  if (code !== 130) await finish_update_check?.();
  return code;
}

async function run(argv: string[]): Promise<number> {
  const json = argv.includes("--json");
  try {
    return await dispatch(argv);
  } catch (e) {
    const failure = describe(e);
    if (failure.exit === 130) return 130;
    if (json) json_error(failure.code, failure.message, failure.hint);
    else error(failure.message, failure.hint);
    return failure.exit;
  }
}
