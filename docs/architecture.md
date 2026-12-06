# Architecture

The package accepts a public post URL and returns a normalized `MediaResult`.
Paths are relative to [`packages/core`](../packages/core). The public entry
points are exported from [`src/index.ts`](../packages/core/src/index.ts).

## Request path

```text
resolve(url, options)
  -> route(url)
  -> platform extractor
  -> http_get/http_post
  -> global fetch
  -> MediaResult
```

[`src/resolve.ts`](../packages/core/src/resolve.ts) selects an extractor through
[`src/router.ts`](../packages/core/src/router.ts). The router removes a leading
`www.` and matches the hostname. Pinterest also accepts subdomains. An unmatched
hostname produces `PlatformNotSupportedError`.

The extractor parses the platform response into the common types in
[`src/types.ts`](../packages/core/src/types.ts).
[`src/http.ts`](../packages/core/src/http.ts) supplies default request headers,
applies the per-request timeout, and turns failed HTTP responses into
`NetworkError`.

## Source map

| Path                         | Responsibility                                                     |
| ---------------------------- | ------------------------------------------------------------------ |
| `src/index.ts`               | Public functions, types, and error exports.                        |
| `src/resolve.ts`             | Resolves one post through the router.                              |
| `src/router.ts`              | Maps supported hostnames to extractors.                            |
| `src/http.ts`                | GET and POST wrappers around `fetch`.                              |
| `src/errors.ts`              | Public error classes.                                              |
| `src/types.ts`               | Public result, media, and Instagram listing types.                 |
| `src/extractors/*.ts`        | Platform-specific URL parsing, requests, and response mapping.     |
| `scripts/eval.ts`            | Prints fixture results for local inspection.                       |
| `tests/fixtures.ts`          | Post and account inputs used by replay tests and eval.             |
| `tests/support/transport.ts` | Replays or records HTTP responses for tests.                       |
| `tests/replay/`              | Behavioral tests for extractors, Instagram listing, and recording. |

## Instagram listing

[`src/extractors/instagram-posts.ts`](../packages/core/src/extractors/instagram-posts.ts)
uses the Instagram extractor's shared media lookup for `detail: true`. It
validates the username before the first request, returns pages of up to 12
posts, and uses the returned cursor for later pages.

[`src/extractors/instagram-session.ts`](../packages/core/src/extractors/instagram-session.ts)
holds the signed-in path. It reads the request tokens and the viewer from the
signed-in home page, builds the cookie and same-origin headers, and reads a post
from the v1 media API. The listing and the post extractor switch to it when the
options carry a `sessionid` cookie.

## Build boundary

[`bunup.config.ts`](../packages/core/bunup.config.ts) builds `src/index.ts` into
`dist/index.js` and `dist/index.d.ts`. The package publishes `dist`,
`readme.md`, and `LICENSE`, as declared in
[`package.json`](../packages/core/package.json).
