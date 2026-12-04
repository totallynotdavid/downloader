import { afterEach, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import resolve from "../../src/extractors/tiktok.ts";

const real_fetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = real_fetch;
});

const ANSWER = 4242;
const b64 = (data: string | Buffer) => Buffer.from(data).toString("base64");

function challenge_page(): string {
  const digest = createHash("sha256").update(`salt${ANSWER}`).digest();
  const cs = b64(JSON.stringify({ v: { a: b64("salt"), c: b64(digest) } }));
  return [
    `<p id="wci" class="_wafchallengeid"></p>`,
    `<p id="cs" class="${cs}"></p>`,
    `<p id="rci" class="_wafchallengerci"></p>`,
    `<p id="rs" class="rsvalue"></p>`,
  ].join("");
}

function post_page(): string {
  const state = {
    __DEFAULT_SCOPE__: {
      "webapp.video-detail": {
        statusCode: 0,
        itemInfo: {
          itemStruct: {
            id: "1",
            desc: "a post",
            author: { uniqueId: "acct" },
            video: { playAddr: "https://cdn.example/v.mp4" },
          },
        },
      },
    },
  };
  return `<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application/json">${JSON.stringify(state)}</script>`;
}

test("a challenge page is solved and the post is fetched again", async () => {
  const cookies: Array<string | null> = [];
  globalThis.fetch = (async (_: string, init?: RequestInit) => {
    const cookie = new Headers(init?.headers).get("cookie");
    cookies.push(cookie);
    if (!cookie) return new Response(challenge_page());
    return new Response(post_page(), {
      headers: { "set-cookie": "tt_chain_token=chain; Path=/" },
    });
  }) as typeof fetch;

  const result = await resolve("https://www.tiktok.com/@acct/video/1", {});

  expect(cookies).toHaveLength(2);
  const sent = new Map(
    (cookies[1] ?? "").split("; ").map((pair) => {
      const at = pair.indexOf("=");
      return [pair.slice(0, at), pair.slice(at + 1)] as const;
    }),
  );
  const answer = JSON.parse(
    Buffer.from(sent.get("_wafchallengeid") ?? "", "base64").toString(),
  );
  expect(Buffer.from(answer.d, "base64").toString()).toBe(String(ANSWER));
  expect(sent.get("_wafchallengerci")).toBe("rsvalue");

  expect(result.urls).toEqual([
    {
      type: "video",
      url: "https://cdn.example/v.mp4",
      filename: "tiktok-1.mp4",
    },
  ]);
  expect(result.headers).toEqual({
    Referer: "https://www.tiktok.com/",
    Cookie: "tt_chain_token=chain",
  });
});

test("a challenge with no answer in range reports the missing post data", async () => {
  // No n matches this digest, so the page stays a challenge.
  const unsolvable = `<p id="wci" class="w"></p><p id="cs" class="${b64(
    JSON.stringify({ v: { a: b64("salt"), c: b64("nope") } }),
  )}"></p>`;
  globalThis.fetch = (async () =>
    new Response(unsolvable)) as unknown as typeof fetch;
  await expect(
    resolve("https://www.tiktok.com/@acct/video/1", {}),
  ).rejects.toThrow("No post data on the page");
  // The solver tries all million candidates before it gives up.
}, 30_000);
