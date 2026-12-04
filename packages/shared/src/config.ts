import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

export type Config = {
  welcomed?: boolean;
  // The newest downloader-cli release, as of checked_at.
  update?: { checked_at: string; latest: string };
};

export type InstagramSession = {
  cookies: Record<string, string>;
  username?: string;
  saved_at: string;
};

export type Auth = {
  instagram?: InstagramSession;
};

export function config_dir(): string {
  const override = process.env["DOWNLOADER_CONFIG_DIR"];
  if (override) return override;
  const base =
    process.env["XDG_CONFIG_HOME"] ||
    (process.platform === "win32"
      ? (process.env["APPDATA"] ?? join(homedir(), "AppData", "Roaming"))
      : join(homedir(), ".config"));
  return join(base, "downloader");
}

async function read_json<T>(name: string): Promise<T | undefined> {
  try {
    return JSON.parse(await readFile(join(config_dir(), name), "utf8")) as T;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw e;
  }
}

// Written to a temporary file and renamed, so a crash never leaves a
// half-written file. Mode 0600 because auth.json holds session cookies.
async function write_json(name: string, value: unknown): Promise<void> {
  const dir = config_dir();
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const path = join(dir, name);
  const tmp = `${path}.${process.pid}.tmp`;
  await writeFile(tmp, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
  await rename(tmp, path);
}

export async function read_config(): Promise<Config> {
  return (await read_json<Config>("config.json")) ?? {};
}

export async function write_config(config: Config): Promise<void> {
  await write_json("config.json", config);
}

export async function read_auth(): Promise<Auth> {
  return (await read_json<Auth>("auth.json")) ?? {};
}

export async function write_auth(auth: Auth): Promise<void> {
  if (Object.keys(auth).length === 0) {
    await rm(join(config_dir(), "auth.json"), { force: true });
    return;
  }
  await write_json("auth.json", auth);
}
