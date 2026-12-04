import { execFile } from "node:child_process";
import { createDecipheriv, pbkdf2Sync } from "node:crypto";
import { copyFile, mkdtemp, readdir, rm, stat } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { promisify } from "node:util";
import { UsageError } from "./args.ts";
import { on_instagram } from "./cookies.ts";
import { CliError } from "./errors.ts";
import { debug } from "./output.ts";
import type { Cookies } from "./session.ts";

type Chromium = {
  name: string;
  // Data directories under ~/.config on Linux and Application Support on macOS.
  linux: string[];
  mac: string;
  // The libsecret `application` attribute and the macOS Keychain service.
  keyring: string;
  keychain: string;
};

const CHROMIUM: Record<string, Chromium> = {
  chrome: {
    name: "Chrome",
    linux: ["google-chrome"],
    mac: "Google/Chrome",
    keyring: "chrome",
    keychain: "Chrome Safe Storage",
  },
  chromium: {
    name: "Chromium",
    linux: ["chromium", "../snap/chromium/common/chromium"],
    mac: "Chromium",
    keyring: "chromium",
    keychain: "Chromium Safe Storage",
  },
  brave: {
    name: "Brave",
    linux: ["BraveSoftware/Brave-Browser"],
    mac: "BraveSoftware/Brave-Browser",
    keyring: "brave",
    keychain: "Brave Safe Storage",
  },
  edge: {
    name: "Edge",
    linux: ["microsoft-edge"],
    mac: "Microsoft Edge",
    keyring: "microsoft-edge",
    keychain: "Microsoft Edge Safe Storage",
  },
};

export const BROWSERS = ["firefox", ...Object.keys(CHROMIUM)];

const EXPORT_HINT =
  "export the cookies with a cookies.txt extension and run downloader login --cookies <file>.";

const run = promisify(execFile);

// Node 22 warns on stderr the first time node:sqlite loads. The warning says
// nothing a user can act on, so it is dropped for this one import.
async function sqlite(): Promise<typeof DatabaseSync> {
  const emit = process.emitWarning;
  process.emitWarning = ((warning: string | Error, ...rest: unknown[]) => {
    if (String(warning).includes("SQLite")) return;
    (emit as (...args: unknown[]) => void).call(process, warning, ...rest);
  }) as typeof process.emitWarning;
  try {
    return (await import("node:sqlite")).DatabaseSync;
  } finally {
    process.emitWarning = emit;
  }
}

// A running browser holds its cookie database open and keeps recent writes in
// the -wal file, so the query runs on a private copy of both.
async function query<T>(file: string, sql: string): Promise<T[]> {
  const Database = await sqlite();
  const dir = await mkdtemp(join(tmpdir(), "downloader-cookies-"));
  try {
    const copy = join(dir, "cookies.sqlite");
    await copyFile(file, copy);
    for (const suffix of ["-wal", "-shm"]) {
      await copyFile(`${file}${suffix}`, `${copy}${suffix}`).catch(() => {});
    }
    const db = new Database(copy);
    try {
      return db.prepare(sql).all() as T[];
    } finally {
      db.close();
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

// Cookie databases in each root's profile directories, newest first, so the
// profile in daily use wins when several are signed in.
async function find_databases(
  roots: string[],
  names: string[],
): Promise<string[]> {
  const found: { file: string; mtime: number }[] = [];
  for (const root of roots) {
    const entries = await readdir(root).catch(() => [] as string[]);
    for (const entry of entries) {
      for (const name of names) {
        const file = join(root, entry, name);
        const info = await stat(file).catch(() => undefined);
        if (info?.isFile()) found.push({ file, mtime: info.mtimeMs });
      }
    }
  }
  return found.toSorted((a, b) => b.mtime - a.mtime).map((d) => d.file);
}

// Node reads $HOME on each call on POSIX; Bun caches it at start, so the
// variable is read here to behave the same under both.
function home_dir(): string {
  return (process.platform !== "win32" && process.env["HOME"]) || homedir();
}

function firefox_roots(): string[] {
  const home = home_dir();
  if (process.platform === "win32") {
    const appdata = process.env["APPDATA"] ?? join(home, "AppData", "Roaming");
    return [join(appdata, "Mozilla", "Firefox", "Profiles")];
  }
  if (process.platform === "darwin") {
    return [
      join(home, "Library", "Application Support", "Firefox", "Profiles"),
    ];
  }
  return [
    join(home, ".mozilla", "firefox"),
    join(home, ".config", "mozilla", "firefox"),
    join(home, "snap", "firefox", "common", ".mozilla", "firefox"),
    join(home, ".var", "app", "org.mozilla.firefox", ".mozilla", "firefox"),
  ];
}

type FirefoxRow = { host: string; name: string; value: string };

async function firefox_cookies(file: string): Promise<Cookies> {
  const rows = await query<FirefoxRow>(
    file,
    "SELECT host, name, value FROM moz_cookies WHERE host LIKE '%instagram.com'",
  );
  const cookies: Cookies = {};
  for (const row of rows) {
    if (on_instagram(row.host)) cookies[row.name] = row.value;
  }
  return cookies;
}

function chromium_roots(browser: Chromium): string[] {
  const home = home_dir();
  if (process.platform === "darwin") {
    return [join(home, "Library", "Application Support", browser.mac)];
  }
  return browser.linux.map((dir) => join(home, ".config", dir));
}

async function secret(
  command: string,
  args: string[],
): Promise<string | undefined> {
  try {
    const { stdout } = await run(command, args, { timeout: 60_000 });
    return stdout.trim() || undefined;
  } catch (e) {
    debug(`${command} found no password: ${(e as Error).message}`);
    return undefined;
  }
}

// Chromium encrypts each value with AES-128-CBC under a key derived from a
// password: Linux uses "peanuts" for v10 values and the keyring's password for
// v11, macOS the Keychain's password for both.
function derive(password: string, rounds: number): Buffer {
  return pbkdf2Sync(password, "saltysalt", rounds, 16, "sha1");
}

async function chromium_keys(browser: Chromium): Promise<Buffer[]> {
  if (process.platform === "darwin") {
    const password = await secret("security", [
      "find-generic-password",
      "-w",
      "-s",
      browser.keychain,
    ]);
    return password ? [derive(password, 1003)] : [];
  }
  const password = await secret("secret-tool", [
    "lookup",
    "application",
    browser.keyring,
  ]);
  const passwords = [password, "peanuts", ""].filter(
    (p): p is string => p !== undefined,
  );
  return passwords.map((p) => derive(p, 1));
}

const IV = Buffer.alloc(16, " ");

// From database version 24, SHA-256 of the host precedes each value. A wrong
// key can still pass the padding check, so the value must also read as a
// cookie.
function decrypt(
  blob: Uint8Array,
  keys: Buffer[],
  hashed: boolean,
): string | undefined {
  const data = Buffer.from(blob);
  const version = data.subarray(0, 3).toString("latin1");
  if (version !== "v10" && version !== "v11") return undefined;
  for (const key of keys) {
    try {
      const decipher = createDecipheriv("aes-128-cbc", key, IV);
      let plain = Buffer.concat([
        decipher.update(data.subarray(3)),
        decipher.final(),
      ]);
      if (hashed) plain = plain.subarray(32);
      const value = plain.toString("latin1");
      if (/^[\x20-\x7e]*$/.test(value)) return value;
    } catch {
      // Bad padding: the next key may be the right one.
    }
  }
  return undefined;
}

type ChromiumRow = {
  host_key: string;
  name: string;
  value: string;
  encrypted_value: Uint8Array;
};

async function chromium_cookies(
  file: string,
  browser: Chromium,
  keys: () => Promise<Buffer[]>,
): Promise<Cookies> {
  const [meta] = await query<{ value: string }>(
    file,
    "SELECT value FROM meta WHERE key = 'version'",
  );
  const hashed = Number(meta?.value) >= 24;
  const rows = await query<ChromiumRow>(
    file,
    "SELECT host_key, name, value, encrypted_value FROM cookies WHERE host_key LIKE '%instagram.com'",
  );
  const cookies: Cookies = {};
  for (const row of rows) {
    if (!on_instagram(row.host_key)) continue;
    const value =
      row.value || decrypt(row.encrypted_value, await keys(), hashed);
    if (value === undefined) {
      throw new CliError(
        "browser_encrypted",
        `Could not decrypt ${browser.name}'s cookies`,
        `Sign in to instagram.com in Firefox and pass --browser firefox, or ${EXPORT_HINT}`,
      );
    }
    cookies[row.name] = value;
  }
  return cookies;
}

async function first_session(
  name: string,
  files: string[],
  read: (file: string) => Promise<Cookies>,
): Promise<Cookies> {
  if (files.length === 0) {
    throw new CliError(
      "browser_not_found",
      `No ${name} profile found`,
      `Pass another --browser, or ${EXPORT_HINT}`,
    );
  }
  for (const file of files) {
    const cookies = await read(file);
    debug(`${file}: ${Object.keys(cookies).length} Instagram cookies`);
    if (cookies["sessionid"]) return cookies;
  }
  throw new CliError(
    "no_session",
    `${name} has no Instagram session`,
    `Sign in to instagram.com in ${name}, then run downloader login again.`,
  );
}

// Reads the Instagram cookies of the newest signed-in profile of a browser.
export async function browser_cookies(browser: string): Promise<Cookies> {
  if (browser === "firefox") {
    const files = await find_databases(firefox_roots(), ["cookies.sqlite"]);
    return first_session("Firefox", files, firefox_cookies);
  }
  const chromium = CHROMIUM[browser];
  if (!chromium) {
    throw new UsageError(
      `Unknown browser "${browser}"`,
      `Pass one of ${BROWSERS.join(", ")}.`,
    );
  }
  if (process.platform === "win32") {
    throw new CliError(
      "browser_unsupported",
      `${chromium.name} on Windows encrypts cookies with a key only it can read`,
      `Pass --browser firefox, or ${EXPORT_HINT}`,
    );
  }
  const files = await find_databases(chromium_roots(chromium), [
    join("Network", "Cookies"),
    "Cookies",
  ]);
  // The keyring may prompt the user, so it is asked once, and only when a
  // value needs it.
  let keys: Promise<Buffer[]> | undefined;
  const lazy_keys = () => (keys ??= chromium_keys(chromium));
  return first_session(chromium.name, files, (file) =>
    chromium_cookies(file, chromium, lazy_keys),
  );
}
