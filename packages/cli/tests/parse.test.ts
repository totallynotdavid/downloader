import { describe, expect, test } from "bun:test";
import { closest, UsageError } from "../src/args.ts";
import { parse_pick } from "../src/commands/posts.ts";
import {
  parse_cookies,
  parse_sessionid,
} from "@totallynotdavid/downloader-shared";

describe("parse_pick", () => {
  test("reads numbers and ranges, sorted and unique", () => {
    expect(parse_pick("5-7, 1,3,6")).toEqual([1, 3, 5, 6, 7]);
  });

  test.each(["0", "3-1", "a", "1,,2", ""])("rejects %p", (input) => {
    expect(() => parse_pick(input)).toThrow(UsageError);
  });
});

describe("parse_cookies", () => {
  test("reads a cookies.txt export, HttpOnly lines included", () => {
    const text = [
      "# Netscape HTTP Cookie File",
      ".instagram.com\tTRUE\t/\tTRUE\t0\tcsrftoken\tabc",
      "#HttpOnly_.instagram.com\tTRUE\t/\tTRUE\t0\tsessionid\t1%3Axyz",
      ".example.com\tTRUE\t/\tTRUE\t0\tother\tnope",
      ".evilinstagram.com\tTRUE\t/\tTRUE\t0\tds_user_id\tnope",
    ].join("\n");
    expect(parse_cookies(text)).toEqual({
      csrftoken: "abc",
      sessionid: "1%3Axyz",
    });
  });

  test("reads a browser extension's JSON array", () => {
    const text = JSON.stringify([
      { name: "sessionid", value: "s", domain: ".instagram.com" },
      { name: "other", value: "o", domain: ".example.com" },
      { name: "spoof", value: "x", domain: "evilinstagram.com" },
      { name: "csrftoken", value: "c", domain: "www.instagram.com" },
    ]);
    expect(parse_cookies(text)).toEqual({ sessionid: "s", csrftoken: "c" });
  });

  test("reads a name to value object", () => {
    expect(parse_cookies('{"sessionid":"s","n":1}')).toEqual({
      sessionid: "s",
    });
  });

  test("returns nothing for broken JSON", () => {
    expect(parse_cookies("{oops")).toEqual({});
  });
});

describe("parse_sessionid", () => {
  test("strips a pasted name and trailing semicolon", () => {
    expect(parse_sessionid("  sessionid=123%3Aabc; \n")).toBe("123%3Aabc");
  });
});

describe("closest", () => {
  test("suggests a near name and nothing for a distant one", () => {
    expect(closest("lmit", ["limit", "list", "all"])).toBe("limit");
    expect(closest("zzzzzz", ["limit", "list"])).toBeUndefined();
  });
});
