import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { NetworkError, PlatformNotSupportedError } from "../../src/errors.ts";
import { resolve } from "../../src/index.ts";
import { install_replay } from "../support/transport.ts";

let uninstall: () => void;
let replay: typeof fetch;

beforeAll(() => {
  uninstall = install_replay();
  replay = globalThis.fetch;
});

afterEach(() => {
  globalThis.fetch = replay;
});

afterAll(() => uninstall?.());

test("a share link with a query and a fragment resolves the post", async () => {
  const result = await resolve(
    "https://www.reddit.com/r/interestingasfuck/comments/1drzauu/the_chinese_tianlong3_rocket_accidentally/?utm_source=share&utm_medium=web#comments",
  );
  expect(result.urls[0]?.filename).toBe("reddit-1drzauu.mp4");
});

const PERMALINK = "https://www.reddit.com/r/pics/comments/abc123/a_post/";

const IMAGE_POST = {
  id: "t3_abc123",
  type: "image",
  url: "https://i.redd.it/file1.png",
  created_timestamp: 1_700_000_000_500,
};

const attr = (value: unknown) =>
  JSON.stringify(value).replaceAll("&", "&amp;").replaceAll('"', "&quot;");

// An embed page as embed.reddit.com serves it. Under the wrong subreddit it
// carries only the screenview data and the canonical permalink.
function embed_page(
  post: Record<string, unknown>,
  full: boolean,
  permalink = PERMALINK,
): string {
  const head = `<div id="canonical-url-updater" value="${permalink}"></div><shreddit-screenview-data data="${attr({ post })}"></shreddit-screenview-data>`;
  if (!full) return head;
  return `${head}<h1 class="line-clamp-3 font-semibold">A &amp; B</h1>
<span>Posted by </span> <a class="text-secondary-weak" href="https://www.reddit.com/user/someone/">someone</a>
<faceplate-number number="42" pretty></faceplate-number> upvotes`;
}

const MPD = `<MPD><Period>
<AdaptationSet contentType="video">
<Representation bandwidth="9" height="480" mimeType="video/mp4"><BaseURL>DASH_480.mp4</BaseURL></Representation>
<Representation bandwidth="5" height="720" mimeType="video/mp4"><BaseURL>DASH_720.mp4</BaseURL></Representation>
</AdaptationSet>
<AdaptationSet contentType="audio">
<Representation bandwidth="64" mimeType="audio/mp4"><BaseURL>DASH_AUDIO_64.mp4</BaseURL></Representation>
<Representation bandwidth="128" mimeType="audio/mp4"><BaseURL>DASH_AUDIO_128.mp4</BaseURL></Representation>
</AdaptationSet>
</Period></MPD>`;

// Serves the embed pages of one post in r/pics and its DASH manifest, and
// redirects a share link to its permalink.
function stub(post: Record<string, unknown>): string[] {
  const requests: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input instanceof Request ? input.url : input);
    requests.push(url);
    if (url.endsWith("/DASHPlaylist.mpd")) return new Response(MPD);
    if (url.includes("/s/")) {
      const res = new Response("");
      Object.defineProperty(res, "url", { value: PERMALINK });
      return res;
    }
    return new Response(embed_page(post, url.includes("/r/pics/")));
  }) as typeof fetch;
  return requests;
}

test("a post URL with no subreddit refetches the embed under the real one", async () => {
  const requests = stub(IMAGE_POST);
  const result = await resolve("https://redd.it/abc123", {});
  expect(requests).toEqual([
    "https://embed.reddit.com/r/u/comments/abc123/",
    "https://embed.reddit.com/r/pics/comments/abc123/",
  ]);
  expect(result).toEqual({
    urls: [
      {
        type: "image",
        url: "https://i.redd.it/file1.png",
        filename: "reddit-file1.png",
      },
    ],
    headers: {},
    meta: {
      title: "A & B",
      author: "someone",
      platform: "reddit",
      likes: 42,
      timestamp: 1_700_000_000,
    },
  });
});

test("a post on a user profile is read from the subreddit u_<name>", async () => {
  const permalink = "https://www.reddit.com/user/someone/comments/abc123/x/";
  const requests: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input);
    requests.push(url);
    const full = url.includes("/r/u_someone/");
    return new Response(embed_page(IMAGE_POST, full, permalink));
  }) as typeof fetch;

  const result = await resolve("https://redd.it/abc123", {});
  expect(requests).toEqual([
    "https://embed.reddit.com/r/u/comments/abc123/",
    "https://embed.reddit.com/r/u_someone/comments/abc123/",
  ]);
  expect(result.meta.author).toBe("someone");

  requests.length = 0;
  await resolve(permalink, {});
  expect(requests).toEqual([
    "https://embed.reddit.com/r/u_someone/comments/abc123/",
  ]);
});

test("a share link follows its redirect to the permalink", async () => {
  const requests = stub(IMAGE_POST);
  const result = await resolve("https://www.reddit.com/r/pics/s/Tok3n", {});
  expect(requests).toEqual([
    "https://www.reddit.com/r/pics/s/Tok3n",
    "https://embed.reddit.com/r/pics/comments/abc123/",
  ]);
  expect(result.urls[0]?.url).toBe("https://i.redd.it/file1.png");
});

test("a video page without muxed MP4s falls back to DASH video and audio", async () => {
  stub({ ...IMAGE_POST, type: "video", url: "https://v.redd.it/vid1" });
  const result = await resolve(PERMALINK);
  expect(result.urls).toEqual([
    {
      type: "video",
      url: "https://v.redd.it/vid1/DASH_720.mp4",
      filename: "reddit-abc123-video.mp4",
    },
    {
      type: "audio",
      url: "https://v.redd.it/vid1/DASH_AUDIO_128.mp4",
      filename: "reddit-abc123-audio.m4a",
    },
  ]);
});

test("a link to an unsupported site names the link", async () => {
  stub({ ...IMAGE_POST, type: "link", url: "https://example.com/article" });
  const error = await resolve(PERMALINK).catch((e: unknown) => e);
  expect(error).toBeInstanceOf(PlatformNotSupportedError);
  expect((error as Error).message).toContain("https://example.com/article");
});

test("a text post is a post with no media", async () => {
  stub({ ...IMAGE_POST, type: "text", url: undefined });
  const error = await resolve(PERMALINK).catch((e: unknown) => e);
  expect(error).toBeInstanceOf(NetworkError);
  expect((error as NetworkError).statusCode).toBe(404);
});

test("a missing post is not found", async () => {
  globalThis.fetch = (async () =>
    new Response(
      `<h1 id="shreddit-forbidden-title">Page not found</h1>`,
    )) as unknown as typeof fetch;
  const error = await resolve(
    "https://www.reddit.com/r/pics/comments/zzzzzz/",
  ).catch((e: unknown) => e);
  expect(error).toBeInstanceOf(NetworkError);
  expect((error as NetworkError).statusCode).toBe(404);
});
