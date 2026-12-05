# @totallynotdavid/downloader

`@totallynotdavid/downloader` is a TypeScript library for applications that need
direct media URLs from public social posts. Pass a post URL to `resolve`, then
fetch the returned media with the returned headers. The library parses public
responses; it does not download files or run a browser. For Instagram it can use
a session you pass in, but it never logs in itself.

To download from the terminal, use the command line tool,
[`@totallynotdavid/downloader-cli`](https://github.com/totallynotdavid/downloader/tree/master/apps/cli#readme).

## Install

```sh
npm install @totallynotdavid/downloader
```

## Resolve a post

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

The supported platform URL forms are listed in
[Using the library](docs/usage.md). `listInstagramPosts` lists an Instagram
account's posts, `listInstagramSaved` the session account's saved posts, and
`listFacebookPosts` a Facebook page's.

## Documentation

- [Using the library](docs/usage.md) covers the result, options, and supported
  URL forms.
- [Instagram](docs/instagram.md) covers post resolution and account listing.
- [Errors](docs/errors.md) covers the exported error classes.
- [Architecture](docs/architecture.md) maps the source modules and request path.

[Contributing](https://github.com/totallynotdavid/downloader/blob/master/.github/CONTRIBUTING.md)
covers local setup and checks.

## License

MIT
