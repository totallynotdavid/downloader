import { afterEach, expect, test } from "bun:test";
import { NetworkError } from "../../src/errors.ts";
import resolve from "../../src/extractors/youtube.ts";

const real_fetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = real_fetch;
});

const BOT_CHECK = {
  playabilityStatus: {
    status: "LOGIN_REQUIRED",
    reason: "Sign in to confirm you're not a bot",
  },
};

const PLAYABLE = {
  playabilityStatus: { status: "OK" },
  videoDetails: { title: "t", author: "a", viewCount: "1" },
  streamingData: {
    formats: [
      {
        url: "https://media.example/18",
        mimeType: "video/mp4",
        width: 640,
        bitrate: 1,
        audioChannels: 2,
      },
    ],
  },
};

// Serves the watch page and /next, and answers /player per client name.
function stub(players: Record<string, unknown>): Array<Headers> {
  const player_requests: Array<Headers> = [];
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    if (url.includes("/watch")) {
      return new Response(`ytcfg.set({"VISITOR_DATA":"visitor"})`);
    }
    if (url.includes("/next")) return Response.json({});
    player_requests.push(headers);
    const name = headers.get("x-youtube-client-name") ?? "";
    return Response.json(players[name] ?? BOT_CHECK);
  }) as typeof fetch;
  return player_requests;
}

const URL = "https://www.youtube.com/shorts/aaaaaaaaaaa";

test("a bot check on the first client falls back to VISIONOS with the visitor", async () => {
  const requests = stub({ "92": BOT_CHECK, "101": PLAYABLE });
  const result = await resolve(URL, {});
  expect(result.urls.map((u) => u.url)).toEqual(["https://media.example/18"]);
  expect(requests.map((h) => h.get("x-youtube-client-name"))).toEqual([
    "92",
    "101",
  ]);
  expect(requests[1]?.get("x-goog-visitor-id")).toBe("visitor");
});

test("a bot check on every client is a refused request", async () => {
  stub({});
  const error = await resolve(URL, {}).catch((e: unknown) => e);
  expect(error).toBeInstanceOf(NetworkError);
  expect((error as NetworkError).statusCode).toBe(403);
  expect((error as Error).message).toBe(
    "YouTube: Sign in to confirm you're not a bot",
  );
});
