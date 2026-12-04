import { afterAll, beforeEach, describe, expect, mock, test } from "bun:test";
import { createCipheriv, createHash, pbkdf2Sync } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import * as core from "@totallynotdavid/downloader";

// The session check is the one network call; it accepts a session whose
// sessionid starts with "good".
mock.module("@totallynotdavid/downloader", () => ({
  ...core,
  getInstagramViewer: async ({
    cookies,
  }: {
    cookies: Record<string, string>;
  }) => {
    if (!cookies["sessionid"]?.startsWith("good")) {
      throw new core.BlockedError("refused", 401);
    }
    return { username: "viewer" };
  },
}));

const { main } = await import("../src/main.ts");

const root = await mkdtemp(join(tmpdir(), "downloader-browser-"));
const home = join(root, "home");
const config = join(root, "config");
const env = { ...process.env };

process.env["HOME"] = home;
process.env["DOWNLOADER_CONFIG_DIR"] = config;
process.env["DOWNLOADER_NO_UPDATE_CHECK"] = "1";

afterAll(async () => {
  process.env = env;
  await rm(root, { recursive: true, force: true });
});

beforeEach(async () => {
  await rm(root, { recursive: true, force: true });
  await mkdir(home, { recursive: true });
});

async function database(path: string, schema: string): Promise<DatabaseSync> {
  await mkdir(join(path, ".."), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(schema);
  return db;
}

async function firefox(profile: string, rows: [string, string, string][]) {
  const db = await database(
    join(home, ".mozilla", "firefox", profile, "cookies.sqlite"),
    "CREATE TABLE moz_cookies (host TEXT, name TEXT, value TEXT)",
  );
  const insert = db.prepare("INSERT INTO moz_cookies VALUES (?, ?, ?)");
  for (const row of rows) insert.run(...row);
  db.close();
}

// Encrypts as Chromium does on Linux without a keyring: v10, the key derived
// from "peanuts", and from version 24 SHA-256 of the host before the value.
function seal(host: string, value: string, password = "peanuts"): Buffer {
  const key = pbkdf2Sync(password, "saltysalt", 1, 16, "sha1");
  const cipher = createCipheriv("aes-128-cbc", key, Buffer.alloc(16, " "));
  const plain = Buffer.concat([
    createHash("sha256").update(host).digest(),
    Buffer.from(value),
  ]);
  return Buffer.concat([
    Buffer.from("v10"),
    cipher.update(plain),
    cipher.final(),
  ]);
}

async function chrome(cookies: [string, string, Buffer][]) {
  const db = await database(
    join(home, ".config", "google-chrome", "Default", "Network", "Cookies"),
    `CREATE TABLE meta (key TEXT, value TEXT);
     INSERT INTO meta VALUES ('version', '24');
     CREATE TABLE cookies (host_key TEXT, name TEXT, value TEXT, encrypted_value BLOB)`,
  );
  const insert = db.prepare("INSERT INTO cookies VALUES (?, ?, '', ?)");
  for (const row of cookies) insert.run(...row);
  db.close();
}

async function login(...args: string[]) {
  const chunks: string[] = [];
  const write = process.stdout.write;
  process.stdout.write = ((chunk: string) => {
    chunks.push(chunk);
    return true;
  }) as typeof process.stdout.write;
  try {
    const code = await main(["login", ...args, "--json"]);
    return { code, out: JSON.parse(chunks.join("")) };
  } finally {
    process.stdout.write = write;
  }
}

async function saved_cookies() {
  const auth = JSON.parse(await readFile(join(config, "auth.json"), "utf8"));
  return auth.instagram.cookies;
}

describe("login --browser", () => {
  test("firefox: saves the signed-in profile's Instagram cookies", async () => {
    await firefox("old.default", [[".instagram.com", "csrftoken", "x"]]);
    await firefox("abc.default-release", [
      [".instagram.com", "sessionid", "good-ff"],
      [".instagram.com", "csrftoken", "c1"],
      [".example.com", "sessionid", "other-site"],
    ]);
    const { code, out } = await login("--browser", "firefox");
    expect(code).toBe(0);
    expect(out.data).toEqual({ platform: "instagram", username: "viewer" });
    expect(await saved_cookies()).toEqual({
      sessionid: "good-ff",
      csrftoken: "c1",
    });
  });

  test("chrome: decrypts the values", async () => {
    await chrome([
      [".instagram.com", "sessionid", seal(".instagram.com", "good-chrome")],
      [".instagram.com", "ds_user_id", seal(".instagram.com", "42")],
    ]);
    const { code } = await login("--browser", "chrome");
    expect(code).toBe(0);
    expect(await saved_cookies()).toEqual({
      sessionid: "good-chrome",
      ds_user_id: "42",
    });
  });

  test("chrome: a value under an unknown key fails with a hint", async () => {
    await chrome([
      [".instagram.com", "sessionid", seal(".instagram.com", "good", "other")],
    ]);
    const { code, out } = await login("--browser", "chrome");
    expect(code).toBe(1);
    expect(out.error.code).toBe("browser_encrypted");
    expect(out.error.hint).toContain("--cookies");
  });

  test("a browser signed out of Instagram is no session", async () => {
    await firefox("abc.default", [[".instagram.com", "csrftoken", "c"]]);
    const { code, out } = await login("--browser", "firefox");
    expect(code).toBe(1);
    expect(out.error.code).toBe("no_session");
  });

  test("a missing browser is named", async () => {
    const { code, out } = await login("--browser", "brave");
    expect(code).toBe(1);
    expect(out.error).toMatchObject({
      code: "browser_not_found",
      message: "No Brave profile found",
    });
  });

  test("an expired browser session is not saved", async () => {
    await firefox("abc.default", [[".instagram.com", "sessionid", "stale"]]);
    const { code, out } = await login("--browser", "firefox");
    expect(code).toBe(1);
    expect(out.error.code).toBe("session_invalid");
  });

  test("an unknown browser is a usage error", async () => {
    const { code } = await login("--browser", "netscape");
    expect(code).toBe(2);
  });
});
