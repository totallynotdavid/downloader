@totallynotdavid/downloader 1.3.0 is out.

This is an additive release: Instagram requests can now carry a session, and
four extractor fixes land with it. Code written for 1.2.0 runs unchanged.

Instagram blocks anonymous requests from many datacenter IPs and hides private
accounts from logged-out visitors. Pass the browser's `sessionid` cookie as the
new `cookies` option and `resolve` and `listInstagramPosts` sign in instead. The
library never logs in itself; the session is one you already hold. Signed in,
`listInstagramPosts` reads the grid the way the web app does, so `detail: true`
adds no request. A cursor works only in the mode that returned it.

The new `getInstagramViewer(options)` returns `{ id, username }` for a session
in one request. Use it to check that a session still works. A missing,
signed-out or expired session rejects with `BlockedError`. The `InstagramViewer`
type is exported with it.

The fixes:

- HTTP: a lowercase caller header now replaces the default instead of joining
  it, and the timeout now covers the response body, so a response that stalls
  after its headers no longer hangs `resolve`.
- Instagram: account paths such as `/ap/tagged/` reject with `ParseError`
  instead of sending a request.
- Reddit: share links with a query or fragment resolve again.
- YouTube: a watch URL with `v` after another parameter is accepted, and
  `meta.title` keeps characters such as a trailing question mark.

The rest is dependency updates, tests, and a move of the source into
`packages/core` of a workspace. The published package is the same.

A command line tool, `downloader`, is now released from the same repository as
standalone binaries on its own GitHub releases. It uses this library.

## Known problems

Instagram can still block anonymous requests from datacenter IPs. Pass a
session, or use a residential proxy as `docs/instagram.md` explains.

## What to do

Upgrade with `npm install @totallynotdavid/downloader@1.3.0`. No code changes
are needed. Treat a `sessionid` as a password: anyone who holds it can act as
the account. Report problems at
https://github.com/totallynotdavid/downloader/issues.
