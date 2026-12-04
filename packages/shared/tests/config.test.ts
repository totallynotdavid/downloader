import { afterAll, expect, test } from "bun:test";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { read_auth, write_auth } from "../src/config.ts";

const dir = await mkdtemp(join(tmpdir(), "downloader-config-"));
process.env["DOWNLOADER_CONFIG_DIR"] = join(dir, "nested");

afterAll(() => rm(dir, { recursive: true, force: true }));

test("the auth file is private and removed when empty", async () => {
  const session = { cookies: { sessionid: "s" }, saved_at: "2026-12-04" };
  await write_auth({ instagram: session });
  const path = join(dir, "nested", "auth.json");
  expect((await stat(path)).mode & 0o777).toBe(0o600);
  expect((await stat(join(dir, "nested"))).mode & 0o777).toBe(0o700);
  expect(await read_auth()).toEqual({ instagram: session });

  await write_auth({});
  expect(await read_auth()).toEqual({});
});
