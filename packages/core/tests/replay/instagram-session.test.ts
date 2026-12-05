// The signed-in listing cannot be recorded without a real session in the
// cassettes, so these tests answer fetch with the shapes Instagram sends to a
// logged-in browser.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  BlockedError,
  getInstagramViewer,
  listInstagramComments,
  listInstagramPosts,
  listInstagramReplies,
  listInstagramSaved,
  ParseError,
} from "../../src/index.ts";

const SESSION = { sessionid: "4242%3Aabc%3A1", csrftoken: "csrf" };
const HOME = [
  '["DTSGInitialData",[],{"token":"dtsg-1"}]',
  '["LSD",[],{"token":"lsd-1"}]',
  '["PolarisViewer",[],{"data":{"id":"4242","username":"viewer"}}]',
].join("");

type Call = { url: string; headers: Headers; form: URLSearchParams };

let calls: Call[] = [];
let installed: typeof fetch;

function node(code: string) {
  return {
    code,
    media_type: 1,
    user: { username: "natgeo" },
    image_versions2: { candidates: [{ url: `https://cdn.test/${code}.jpg` }] },
  };
}

function connection(codes: string[], end_cursor: string | null) {
  return {
    data: {
      xdt_api__v1__feed__user_timeline_graphql_connection: {
        edges: codes.map((code) => ({ node: node(code) })),
        page_info: { has_next_page: end_cursor !== null, end_cursor },
      },
    },
  };
}

function serve(home: Response | (() => Response)) {
  globalThis.fetch = (async (
    input: string | URL | Request,
    init?: RequestInit,
  ) => {
    const url = String(input);
    calls.push({
      url,
      headers: new Headers(init?.headers),
      form: new URLSearchParams(init?.body ? String(init.body) : ""),
    });
    if (url === "https://www.instagram.com/") {
      return typeof home === "function" ? home() : home.clone();
    }
    const form = calls.at(-1)?.form;
    const variables = JSON.parse(form?.get("variables") ?? "{}");
    return Response.json(
      variables.after
        ? connection(["C3"], null)
        : connection(["C1", "C2"], "next"),
    );
  }) as typeof fetch;
}

beforeEach(() => {
  calls = [];
  installed = globalThis.fetch;
});

afterEach(() => {
  globalThis.fetch = installed;
});

describe("signed-in listing", () => {
  test("pages with the session tokens and the viewer as actor", async () => {
    serve(new Response(HOME));
    const first = await listInstagramPosts("natgeo", { cookies: SESSION });
    expect(first.posts.map((p) => p.shortcode)).toEqual(["C1", "C2"]);
    expect(first.posts[0]?.thumbnail).toBe("https://cdn.test/C1.jpg");
    expect(first.cursor).toBe("session:next");

    const query = calls[1] as Call;
    expect(query.form.get("fb_dtsg")).toBe("dtsg-1");
    expect(query.form.get("lsd")).toBe("lsd-1");
    expect(query.form.get("av")).toBe("4242");
    expect(query.headers.get("x-csrftoken")).toBe("csrf");
    expect(query.headers.get("sec-fetch-site")).toBe("same-origin");
    expect(query.headers.get("referer")).toBe(
      "https://www.instagram.com/natgeo/",
    );

    const next = await listInstagramPosts("natgeo", {
      cookies: SESSION,
      cursor: first.cursor as string,
    });
    expect(next.posts.map((p) => p.shortcode)).toEqual(["C3"]);
    expect(next.cursor).toBeUndefined();
  });

  test("a bare sessionid gains the ds_user_id it starts with", async () => {
    serve(new Response(HOME));
    await getInstagramViewer({ cookies: { sessionid: "4242%3Aabc" } });
    expect(calls[0]?.headers.get("cookie")).toBe(
      "sessionid=4242%3Aabc; ds_user_id=4242",
    );
  });

  test("a cursor does not cross session modes", async () => {
    serve(new Response(HOME));
    const signed_out = listInstagramPosts("natgeo", {
      cookies: SESSION,
      cursor: "123:abc",
    });
    await expect(signed_out).rejects.toBeInstanceOf(ParseError);
    const signed_in = listInstagramPosts("natgeo", { cursor: "session:abc" });
    await expect(signed_in).rejects.toBeInstanceOf(ParseError);
    expect(calls).toEqual([]);
  });
});

describe("signed-in failures", () => {
  test("a redirect to login is a block", async () => {
    serve(
      () =>
        new Response(null, {
          status: 302,
          headers: { location: "https://www.instagram.com/accounts/login/" },
        }),
    );
    await expect(
      getInstagramViewer({ cookies: SESSION }),
    ).rejects.toBeInstanceOf(BlockedError);
  });

  test("a page without tokens means the session expired", async () => {
    serve(new Response("<html>signed out</html>"));
    await expect(getInstagramViewer({ cookies: SESSION })).rejects.toThrow(
      /expired/,
    );
  });

  test("no sessionid is refused before any request", async () => {
    serve(new Response(HOME));
    await expect(getInstagramViewer({})).rejects.toBeInstanceOf(BlockedError);
    expect(calls).toEqual([]);
  });
});

function feed(codes: string[], next: string | null) {
  return Response.json({
    items: codes.map((code) => ({
      media: { ...node(code), like_count: 7, play_count: 40, taken_at: 1700 },
    })),
    more_available: next !== null,
    next_max_id: next,
  });
}

function serve_saved() {
  globalThis.fetch = (async (
    input: string | URL | Request,
    init?: RequestInit,
  ) => {
    const url = String(input);
    calls.push({
      url,
      headers: new Headers(init?.headers),
      form: new URLSearchParams(),
    });
    if (url === "https://www.instagram.com/") return new Response(HOME);
    return url.includes("max_id=")
      ? feed(["S3"], null)
      : feed(["S1", "S2"], "next/=");
  }) as typeof fetch;
}

describe("saved posts", () => {
  test("pages the viewer's saved feed by max_id", async () => {
    serve_saved();
    const first = await listInstagramSaved("Viewer", {
      cookies: SESSION,
      detail: true,
    });
    expect(first.posts.map((p) => p.shortcode)).toEqual(["S1", "S2"]);
    expect(first.posts[0]?.media?.[0]?.url).toBe("https://cdn.test/S1.jpg");
    expect(first.cursor).toBe("next/=");
    expect(calls.map((c) => c.url)).toEqual([
      "https://www.instagram.com/",
      "https://www.instagram.com/api/v1/feed/saved/posts/",
    ]);

    calls = [];
    const next = await listInstagramSaved("viewer", {
      cookies: SESSION,
      cursor: "next/=",
    });
    expect(next.posts.map((p) => p.shortcode)).toEqual(["S3"]);
    expect(next.cursor).toBeUndefined();
    expect(calls.map((c) => c.url)).toEqual([
      "https://www.instagram.com/api/v1/feed/saved/posts/?max_id=next%2F%3D",
    ]);
  });

  test("each saved post arrives resolved, with its counts", async () => {
    serve_saved();
    const { posts } = await listInstagramSaved("viewer", { cookies: SESSION });
    const [post] = posts;
    expect(post).toMatchObject({ likes: 7, views: 40 });
    expect(post?.resolved?.urls).toEqual([
      {
        type: "image",
        url: "https://cdn.test/S1.jpg",
        filename: "instagram-S1.jpg",
      },
    ]);
    expect(post?.resolved?.meta).toMatchObject({
      author: "natgeo",
      likes: 7,
      views: 40,
      timestamp: 1700,
    });
    expect(calls.map((c) => c.url)).toEqual([
      "https://www.instagram.com/",
      "https://www.instagram.com/api/v1/feed/saved/posts/",
    ]);
  });

  test("a named collection pages its own feed by max_id", async () => {
    serve_saved();
    const first = await listInstagramSaved("viewer", {
      cookies: SESSION,
      collection: "179",
    });
    expect(first.posts.map((p) => p.shortcode)).toEqual(["S1", "S2"]);
    const next = await listInstagramSaved("viewer", {
      cookies: SESSION,
      collection: "179",
      cursor: "next/=",
    });
    expect(first.cursor).toBe("next/=");
    expect(next.posts.map((p) => p.shortcode)).toEqual(["S3"]);
    expect(calls.map((c) => c.url)).toEqual([
      "https://www.instagram.com/",
      "https://www.instagram.com/api/v1/feed/collection/179/posts/",
      "https://www.instagram.com/api/v1/feed/collection/179/posts/?max_id=next%2F%3D",
    ]);
  });

  test("a collection ID that is not a number is refused", async () => {
    serve_saved();
    const bad = listInstagramSaved("viewer", {
      cookies: SESSION,
      collection: "../saved",
    });
    await expect(bad).rejects.toBeInstanceOf(ParseError);
    expect(calls).toEqual([]);
  });

  test("another account's saved posts are refused before the feed", async () => {
    serve_saved();
    const other = listInstagramSaved("natgeo", { cookies: SESSION });
    await expect(other).rejects.toThrow(/visible only to that account/);
    expect(calls.map((c) => c.url)).toEqual(["https://www.instagram.com/"]);
  });

  test("no session is refused before any request", async () => {
    serve_saved();
    await expect(listInstagramSaved("viewer")).rejects.toBeInstanceOf(
      BlockedError,
    );
    expect(calls).toEqual([]);
  });
});

// Post BA is media ID 64: its shortcode is the ID in base 64.
const POST = "https://www.instagram.com/p/BA/";

function comment(pk: string, replies = 0) {
  return {
    pk,
    text: `text ${pk}`,
    created_at: 1700,
    comment_like_count: 2,
    child_comment_count: replies,
    user: { username: "ana" },
  };
}

function serve_comments() {
  globalThis.fetch = (async (
    input: string | URL | Request,
    init?: RequestInit,
  ) => {
    const url = String(input);
    calls.push({
      url,
      headers: new Headers(init?.headers),
      form: new URLSearchParams(),
    });
    const later = url.includes("min_id=");
    if (url.includes("/child_comments/")) {
      return Response.json(
        later
          ? {
              child_comments: [comment("13")],
              has_more_head_child_comments: false,
            }
          : {
              child_comments: [comment("12")],
              has_more_head_child_comments: true,
              next_min_child_cursor: "r/=",
            },
      );
    }
    return Response.json(
      later
        ? { comments: [comment("2")] }
        : { comments: [comment("1", 2)], next_min_id: "c/=" },
    );
  }) as typeof fetch;
}

describe("comments", () => {
  test("pages a post's comments by min_id", async () => {
    serve_comments();
    const first = await listInstagramComments(POST, { cookies: SESSION });
    expect(first.comments).toEqual([
      {
        id: "1",
        author: "ana",
        text: "text 1",
        timestamp: 1700,
        likes: 2,
        replies: 2,
      },
    ]);
    expect(first.cursor).toBe("c/=");
    const next = await listInstagramComments(POST, {
      cookies: SESSION,
      cursor: "c/=",
    });
    expect(next.comments.map((c) => c.id)).toEqual(["2"]);
    expect(next.cursor).toBeUndefined();
    const base =
      "https://www.instagram.com/api/v1/media/64/comments/?can_support_threading=true&permalink_enabled=false";
    expect(calls.map((c) => c.url)).toEqual([base, `${base}&min_id=c%2F%3D`]);
  });

  test("pages one comment's replies and names the parent", async () => {
    serve_comments();
    const first = await listInstagramReplies(POST, "1", { cookies: SESSION });
    expect(first.comments[0]).toMatchObject({ id: "12", parent: "1" });
    expect(first.cursor).toBe("r/=");
    const next = await listInstagramReplies(POST, "1", {
      cookies: SESSION,
      cursor: "r/=",
    });
    expect(next.comments.map((c) => c.id)).toEqual(["13"]);
    expect(next.cursor).toBeUndefined();
    expect(calls.map((c) => c.url)).toEqual([
      "https://www.instagram.com/api/v1/media/64/comments/1/child_comments/",
      "https://www.instagram.com/api/v1/media/64/comments/1/child_comments/?min_id=r%2F%3D",
    ]);
  });

  test("no session, or a URL that is not a post, is refused before any request", async () => {
    serve_comments();
    await expect(listInstagramComments(POST)).rejects.toBeInstanceOf(
      BlockedError,
    );
    await expect(
      listInstagramComments("https://www.instagram.com/natgeo/", {
        cookies: SESSION,
      }),
    ).rejects.toBeInstanceOf(ParseError);
    expect(calls).toEqual([]);
  });
});
