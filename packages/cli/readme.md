# @totallynotdavid/downloader-cli

`downloader` saves the media of a public post from Instagram, TikTok, YouTube,
X, Reddit, Facebook, Pinterest or Imgur to the current directory. Pass `@user`
to list an Instagram account's posts and pick which ones to download. It needs
no login; a saved Instagram session is used only when Instagram refuses
anonymous access.

## Install

Each
[`downloader-cli` release](https://github.com/totallynotdavid/downloader/releases)
attaches a standalone binary for Linux and macOS on x64 and arm64, and for
Windows on x64, with a `SHA256SUMS` file. The binary needs no Node or Bun. On
Linux x64:

```sh
curl -fLo downloader https://github.com/totallynotdavid/downloader/releases/download/downloader-cli-v0.1.0/downloader-linux-x64
chmod +x downloader
sudo mv downloader /usr/local/bin/
```

Other systems take `downloader-linux-arm64`, `downloader-darwin-x64`,
`downloader-darwin-arm64` or `downloader-windows-x64.exe`.

## Download a post

```sh
downloader https://www.instagram.com/p/C9QHtY2Pbor/
```

## Features

- `downloader @natgeo` opens a picker over the account's posts, with more pages
  on request. `--all`, `--limit <n>`, `--pick 1,4-6` and `--list` choose posts
  without a prompt.
- `-o <dir>` saves into a directory. Files that already exist are skipped, and a
  download is written to a `.part` file until it completes.
- `downloader login` saves an Instagram session for blocked networks and private
  accounts. `whoami` and `logout` check and delete it.
- `--json` prints one result envelope on stdout for scripts.

## Documentation

- [Usage](docs/usage.md) covers the commands, login, output, exit codes and the
  config directory.
- `downloader --help` and `downloader <command> --help` list every flag.
- The
  [library](https://github.com/totallynotdavid/downloader/tree/master/packages/core#readme)
  resolves the media URLs this tool downloads.

[Contributing](https://github.com/totallynotdavid/downloader/blob/master/.github/CONTRIBUTING.md)
covers local setup and checks.

## License

MIT
