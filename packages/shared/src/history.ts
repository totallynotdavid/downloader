import { access, appendFile, mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { config_dir } from "./config.ts";

export type Saved = {
  url: string;
  files: string[];
  at: string;
};

const FILE = "history.jsonl";

// One post has many URL spellings: a tracking query, a trailing slash, the
// www host. The key drops them so a post pasted twice matches.
export function history_key(url: string): string {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase().replace(/^(www|m)\./, "");
    return `${host}${u.pathname.replace(/\/+$/, "")}`;
  } catch {
    return url;
  }
}

// Newest first. A line a crash cut short is ignored.
export async function read_history(): Promise<Saved[]> {
  let text: string;
  try {
    text = await readFile(join(config_dir(), FILE), "utf8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw e;
  }
  const entries: Saved[] = [];
  for (const line of text.split("\n")) {
    if (!line) continue;
    try {
      entries.push(JSON.parse(line) as Saved);
    } catch {}
  }
  return entries.toReversed();
}

// Appends one line, so concurrent writers and a crash cost at most a line.
export async function remember(url: string, files: string[]): Promise<Saved> {
  const entry = { url, files, at: new Date().toISOString() };
  const dir = config_dir();
  await mkdir(dir, { recursive: true, mode: 0o700 });
  await appendFile(join(dir, FILE), `${JSON.stringify(entry)}\n`, {
    mode: 0o600,
  });
  return entry;
}

// A post counts as saved while every file it produced is still on disk; a
// deleted file means the user wants it again.
export async function saved_posts(): Promise<Map<string, Saved>> {
  const saved = new Map<string, Saved>();
  const seen = new Set<string>();
  for (const entry of await read_history()) {
    const key = history_key(entry.url);
    if (seen.has(key)) continue;
    seen.add(key);
    if (entry.files.length && (await all_exist(entry.files))) {
      saved.set(key, entry);
    }
  }
  return saved;
}

async function all_exist(paths: string[]): Promise<boolean> {
  try {
    await Promise.all(paths.map((p) => access(p)));
    return true;
  } catch {
    return false;
  }
}
