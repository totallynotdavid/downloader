import pkg from "../package.json" with { type: "json" };
import { read_config, write_config } from "@totallynotdavid/downloader-shared";
import { color, debug, log } from "./output.ts";

const RELEASES =
  "https://api.github.com/repos/totallynotdavid/downloader/releases?per_page=50";
const RELEASE_PAGE = "https://github.com/totallynotdavid/downloader/releases";
const INSTALL =
  "curl -fsSL https://raw.githubusercontent.com/totallynotdavid/downloader/master/packages/cli/install.sh | sh";
const TAG = /^downloader-cli-v(\d+)\.(\d+)\.(\d+)$/;
const CHECK_EVERY_MS = 24 * 60 * 60 * 1000;
// The check runs beside the command and a slow network must not hold the
// exit, so it gives up quickly and tries again on the next run.
const TIMEOUT_MS = 1500;

type Version = [number, number, number];

function parse_tag(tag: string): Version | undefined {
  const m = tag.match(TAG);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : undefined;
}

function newer(a: Version, b: Version): boolean {
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return (a[i] as number) > (b[i] as number);
  }
  return false;
}

// The repository releases two packages, so GitHub's "latest" release may be
// the library's. The newest CLI release is the highest downloader-cli tag.
async function latest_release(): Promise<string | undefined> {
  const res = await fetch(RELEASES, {
    headers: { accept: "application/vnd.github+json" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
  const releases = (await res.json()) as { tag_name: string }[];
  let best: Version | undefined;
  for (const { tag_name } of releases) {
    const v = parse_tag(tag_name);
    if (v && (!best || newer(v, best))) best = v;
  }
  return best?.join(".");
}

function notice(latest: string): void {
  const current = parse_tag(`downloader-cli-v${pkg.version}`);
  const found = parse_tag(`downloader-cli-v${latest}`);
  if (!current || !found || !newer(found, current)) return;
  const how =
    process.platform === "win32" ? `Download it from ${RELEASE_PAGE}` : INSTALL;
  log("");
  log(
    `${color.yellow("Update available:")} ${pkg.version} → ${color.green(latest)}`,
  );
  log(color.dim(how));
}

// Resolves to undefined when the last check is under a day old. A failed
// check counts as a check, so a bad network costs one timeout a day.
async function check(): Promise<{ latest?: string } | undefined> {
  const config = await read_config();
  const last = Date.parse(config.update?.checked_at ?? "");
  if (Date.now() - last < CHECK_EVERY_MS) return undefined;
  try {
    const latest = await latest_release();
    return latest ? { latest } : {};
  } catch (e) {
    debug(`update check failed: ${(e as Error).message}`);
    return {};
  }
}

// Starts the daily release check and returns the step that ends it: it saves
// what the check found and prints a notice when a newer release exists.
export function start_update_check(): () => Promise<void> {
  // Handled now: a rejection left pending while the command runs would end
  // the process as unhandled.
  const found = check().catch((e: unknown) => {
    debug(`update check failed: ${(e as Error).message}`);
    return undefined;
  });
  return () =>
    finish(found).catch((e: unknown) => {
      debug(`update check failed: ${(e as Error).message}`);
    });
}

async function finish(
  found: Promise<{ latest?: string } | undefined>,
): Promise<void> {
  const result = await found;
  const config = await read_config();
  if (result) {
    const latest = result.latest ?? config.update?.latest ?? "";
    config.update = { checked_at: new Date().toISOString(), latest };
    await write_config(config);
  }
  if (config.update?.latest) notice(config.update.latest);
}
