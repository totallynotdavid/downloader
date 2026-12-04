# downloader

Save the photos and videos of public posts from Instagram, TikTok, YouTube, X,
Reddit, Facebook, Pinterest and Imgur. Paste a post link, or name an account and
pick its posts. It needs no login.

```sh
curl -fsSL https://raw.githubusercontent.com/totallynotdavid/downloader/master/apps/cli/install.sh | sh
downloader https://www.instagram.com/p/Df147tCiAyB/
```

[Install](apps/cli#install) covers Windows and the install options. To resolve
posts from your own code, use the library:

```sh
npm install @totallynotdavid/downloader
```

## What is here

- [`apps/cli`](apps/cli#readme) is the `downloader` command. It downloads posts,
  lists an account's posts to pick from, and skips posts it already saved.
- [`apps/windows`](apps/windows#readme) is a native Windows app that drives the
  command, with a download queue and an account grid.
- [`packages/core`](packages/core#readme) is
  [`@totallynotdavid/downloader`](https://www.npmjs.com/package/@totallynotdavid/downloader),
  the TypeScript library that turns a post URL into direct media URLs.
- [`packages/shared`](packages/shared) holds the session, config, download and
  history code the apps share.

[Contributing](.github/CONTRIBUTING.md) covers setup, checks and releases.

## License

MIT
