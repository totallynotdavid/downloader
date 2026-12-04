# downloader

Resolve and download the media of public posts from Instagram, TikTok, YouTube,
X, Reddit, Facebook, Pinterest and Imgur. The repository holds two packages:

- [`@totallynotdavid/downloader`](packages/core#readme), a TypeScript library
  that turns a post URL into direct media URLs.
- [`@totallynotdavid/downloader-cli`](packages/cli#readme), the `downloader`
  command, which downloads the media and lets you pick posts from an Instagram
  account.

```sh
npm install @totallynotdavid/downloader
```

The command ships as a standalone binary on each `downloader-cli`
[release](https://github.com/totallynotdavid/downloader/releases).
[Install](packages/cli#install) shows the download.

[Contributing](.github/CONTRIBUTING.md) covers local setup and checks.

## License

MIT
