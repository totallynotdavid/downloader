import { afterAll, expect, test } from "bun:test";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { read_auth } from "../src/config.ts";
import { pasted_cookies } from "../src/cookies.ts";
import { forget_session, save_session, saved_username } from "../src/login.ts";

const dir = await mkdtemp(join(tmpdir(), "downloader-login-"));
process.env["DOWNLOADER_CONFIG_DIR"] = dir;

afterAll(() => rm(dir, { recursive: true, force: true }));

test("the paste box takes a sessionid or a cookie export", () => {
  expect(pasted_cookies(" sessionid=abc%3A1; ")).toEqual({
    sessionid: "abc%3A1",
  });
  expect(
    pasted_cookies(
      '[{"name":"sessionid","value":"s","domain":".instagram.com"},{"name":"csrftoken","value":"c","domain":".instagram.com"}]',
    ),
  ).toEqual({ sessionid: "s", csrftoken: "c" });
  expect(pasted_cookies('[{"name":"csrftoken","value":"c"}]')).toEqual({});
  expect(pasted_cookies("not a session id")).toEqual({});
  expect(pasted_cookies("")).toEqual({});
});

test("a saved session is what the cli reads, and logout removes it", async () => {
  expect(await saved_username()).toBeUndefined();
  await save_session({ sessionid: "s" }, "someone");
  expect(await saved_username()).toBe("someone");
  expect((await read_auth()).instagram?.cookies).toEqual({ sessionid: "s" });
  if (process.platform !== "win32") {
    expect((await stat(join(dir, "auth.json"))).mode & 0o777).toBe(0o600);
  }
  expect(await forget_session()).toBe(true);
  expect(await saved_username()).toBeUndefined();
  expect(await forget_session()).toBe(false);
});
