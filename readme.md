# downloader

`downloader` saves the photos and videos of public posts from Instagram, TikTok,
YouTube, X, Reddit, Facebook, Pinterest and Imgur. Paste a post link, or name an
account and pick its posts. Public posts need no login. It runs on Linux, macOS
and Windows.

```sh
curl -fsSL https://downloader.rising.sh/install.sh | sh
```

On Windows, in PowerShell: `irm https://downloader.rising.sh/install.ps1 | iex`

```sh
downloader https://www.instagram.com/p/Df147tCiAyB/
```

## Features

- Pick posts from an account: `downloader @natgeo` opens a list, and `--all`,
  `--limit`, `--pick` and `--list` choose without a prompt. Facebook pages work
  the same way.
- Download your Instagram saved posts and collections, filtered by `--type` and
  `--author`, after `downloader login`.
- Save a post's metadata with `--metadata`, and read its comments with
  `downloader comments <url>`.
- Skip posts already saved, resume interrupted downloads, and read URLs from a
  file.
- Print JSON for scripts with `--json`.
- Resolve posts from your own code with the
  [`@totallynotdavid/downloader`](packages/core#readme) library.
- Drive the command from a desktop app: [`apps/windows`](apps/windows#readme) is
  a native Windows app.

The [manual](docs/readme.md) is also at <https://downloader.rising.sh>.
[Contributing](.github/CONTRIBUTING.md) covers setup, checks and releases.

## License

MIT
