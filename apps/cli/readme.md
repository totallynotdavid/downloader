# @totallynotdavid/downloader-cli

`downloader` saves the media of a public post from Instagram, TikTok, YouTube,
X, Reddit, Facebook, Pinterest or Imgur to the current directory. Pass `@user`
or a Facebook page URL to list an account's posts and pick which ones to
download. Pass your own `instagram.com/<you>/saved/` URL to download your saved
posts. It needs no login for public posts; a saved Instagram session is used
when Instagram refuses anonymous access, and always for saved posts.

## Install

On Linux or macOS:

```sh
curl -fsSL https://raw.githubusercontent.com/totallynotdavid/downloader/master/apps/cli/install.sh | sh
```

With Node 22.13 or newer on your `PATH`, the script installs an 80 KB Node
script. Otherwise it installs a standalone binary, about 100 MB because it
carries the Bun runtime. It checks the download against `SHA256SUMS` and
installs to `~/.local/bin`. `DOWNLOADER_BIN_DIR` picks another directory,
`DOWNLOADER_VERSION` another release, and `DOWNLOADER_BINARY=1` the binary.

On Windows, download `downloader-windows-x64.zip` from the newest
[`downloader-cli` release](https://github.com/totallynotdavid/downloader/releases)
and put `downloader.exe` on your `PATH`.

## Download a post

```sh
downloader https://www.instagram.com/p/Df147tCiAyB/
```

## Features

- `downloader @natgeo` opens a picker over the account's posts, with more pages
  on request. `--all`, `--limit <n>`, `--pick 1,4-6` and `--list` choose posts
  without a prompt. A Facebook page URL, such as
  `downloader https://www.facebook.com/natgeo`, works the same way.
- `downloader <url> <url>...` downloads several posts, and
  `downloader - < urls.txt` reads them from a file. A failed post does not stop
  the others.
- `-o <dir>` saves into a directory. Files that already exist are skipped, and a
  download is written to a `.part` file until it completes, and a later run
  resumes it.
- `downloader login` saves an Instagram session for blocked networks and private
  accounts, from a signed-in browser with `--browser firefox` or from a pasted
  cookie. `whoami` and `logout` check and delete it.
- `--json` prints one result envelope on stdout for scripts.

## Documentation

- [Usage](docs/usage.md) covers the commands, login, output, exit codes and the
  config directory.
- [Serve](docs/serve.md) covers the JSON-lines protocol a desktop app drives the
  downloads through.
- `downloader --help` and `downloader <command> --help` list every flag.
- The
  [library](https://github.com/totallynotdavid/downloader/tree/master/packages/core#readme)
  resolves the media URLs this tool downloads.

[Contributing](https://github.com/totallynotdavid/downloader/blob/master/.github/CONTRIBUTING.md)
covers local setup and checks.

## License

MIT
