# @totallynotdavid/downloader

`@totallynotdavid/downloader` is a TypeScript library for applications that need
direct media URLs from public social posts. Pass a post URL to `resolve`, then
fetch the returned media with the returned headers. The library parses public
responses; it does not download files or run a browser. For Instagram it can use
a session you pass in, but it never logs in itself.

```sh
npm install @totallynotdavid/downloader
```

```typescript
import { writeFile } from "node:fs/promises";
import { resolve } from "@totallynotdavid/downloader";

const result = await resolve("https://www.instagram.com/p/DcepzLhTqxC/");

for (const item of result.urls) {
  const response = await fetch(item.url, { headers: result.headers });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${item.url}`);
  await writeFile(item.filename, Buffer.from(await response.arrayBuffer()));
}
```

`result.urls` contains the media. `result.headers` contains headers required by
the media host. `result.meta` contains the post metadata.

## Features

- Resolves Instagram, TikTok, YouTube, X, Reddit, Facebook, Pinterest and Imgur
  posts.
- Lists an Instagram account's posts, the posts a session saved, a saved
  collection and a post's comments, and a Facebook page's posts.
- Throws typed errors for blocks, missing posts and parse failures.
- Has no runtime dependencies.

The [manual](https://downloader.rising.sh/library.html) covers the result,
options, URL forms and errors. To download from the terminal, use the
[command line tool](https://github.com/totallynotdavid/downloader#readme).
[Contributing](https://github.com/totallynotdavid/downloader/blob/master/.github/CONTRIBUTING.md)
covers setup and checks.

## License

MIT
