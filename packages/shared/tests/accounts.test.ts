import { describe, expect, test } from "bun:test";
import { account } from "../src/accounts.ts";

const named = (target: string) => {
  const found = account(target);
  return found && `${found.platform} ${found.handle} ${found.name}`;
};

describe("account", () => {
  test("reads Instagram accounts", () => {
    expect(named("@natgeo")).toBe("instagram natgeo @natgeo");
    expect(named("https://www.instagram.com/natgeo/")).toBe(
      "instagram natgeo @natgeo",
    );
  });

  test("reads an Instagram account's saved posts", () => {
    const saved = "instagram natgeo @natgeo saved posts";
    expect(named("https://www.instagram.com/natgeo/saved/")).toBe(saved);
    expect(named("instagram.com/natgeo/saved/all-posts/")).toBe(saved);
    expect(account("instagram.com/natgeo/saved/")?.private).toBe(true);
    expect(account("instagram.com/natgeo/")?.private).toBeUndefined();
  });

  test("reads a saved collection", () => {
    const target = "https://www.instagram.com/natgeo/saved/trips/179/";
    expect(named(target)).toBe(
      "instagram natgeo @natgeo saved collection trips",
    );
    expect(account(target)?.private).toBe(true);
    expect(named("instagram.com/natgeo/saved/trips/abc/")).toBeUndefined();
  });

  test("reads Facebook pages and profiles", () => {
    expect(named("https://www.facebook.com/natgeo")).toBe(
      "facebook natgeo facebook.com/natgeo",
    );
    expect(named("m.facebook.com/natgeo/videos")).toBe(
      "facebook natgeo facebook.com/natgeo",
    );
    expect(named("https://www.facebook.com/profile.php?id=4")).toBe(
      "facebook 4 facebook.com/profile.php?id=4",
    );
    expect(named("https://www.facebook.com/people/Jane-Doe/1000/")).toBe(
      "facebook 1000 facebook.com/people/Jane-Doe/1000",
    );
  });

  test("leaves post, video and section URLs to the downloader", () => {
    for (const target of [
      "https://www.instagram.com/p/C9QHtY2Pbor/",
      "https://www.instagram.com/explore/",
      "https://www.instagram.com/natgeo/saved/audio/",
      "https://www.instagram.com/natgeo/reels/",
      "https://www.facebook.com/natgeo/posts/123",
      "https://www.facebook.com/watch/?v=1",
      "https://www.facebook.com/share/p/abc/",
      "https://www.facebook.com/profile.php",
      "https://fb.watch/abc/",
      "https://www.tiktok.com/@user",
      "natgeo",
    ]) {
      expect(named(target)).toBeUndefined();
    }
  });
});
