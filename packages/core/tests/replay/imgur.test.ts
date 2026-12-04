import { afterEach, expect, test } from "bun:test";
import { resolve } from "../../src/index.ts";

const real_fetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = real_fetch;
});

const ALBUM = {
  id: "Ab12C",
  title: "Maps",
  account_url: null,
  account_id: 7,
  datetime: 1_700_000_000,
  images: [
    { id: "Img01", type: "image/png", link: "https://i.imgur.com/Img01.png" },
  ],
};

// Serves one album and answers the account lookup with the given status.
function stub(account_status: number): string[] {
  const paths: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = new URL(String(input));
    paths.push(url.pathname + url.search.replace(/[?&]client_id=\w+/, ""));
    if (url.pathname === "/3/account/") {
      return account_status === 200
        ? Response.json({ data: { url: "mapper" } })
        : new Response("{}", { status: account_status });
    }
    return Response.json({ data: ALBUM });
  }) as typeof fetch;
  return paths;
}

test("an album link reads the album and looks up its uploader", async () => {
  const paths = stub(200);
  const result = await resolve("https://imgur.com/a/some-maps-Ab12C");
  expect(paths).toEqual(["/3/album/Ab12C", "/3/account/?account_id=7"]);
  expect(result.meta).toEqual({
    title: "Maps",
    author: "mapper",
    platform: "imgur",
    timestamp: 1_700_000_000,
  });
  expect(result.urls[0]?.filename).toBe("imgur-Img01.png");
});

test("a deleted uploader leaves the author unknown", async () => {
  stub(404);
  const result = await resolve("https://imgur.com/a/Ab12C");
  expect(result.meta.author).toBe("Unknown");
});
