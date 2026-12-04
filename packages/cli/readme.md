# @totallynotdavid/downloader-cli

`downloader` saves the media of a public post from Instagram, TikTok, YouTube,
X, Reddit, Facebook, Pinterest or Imgur to the current directory. Pass `@user`
to list an Instagram account's posts and pick which ones to download. It needs
no login; a saved Instagram session is used only when Instagram refuses
anonymous access.

## Install

On Linux or macOS:

```sh
curl -fsSL https://raw.githubusercontent.com/totallynotdavid/downloader/master/packages/cli/install.sh | sh
```

With Node 22.13 or newer on your `PATH`, the script installs an 80 KB Node
script. Otherwise it installs a standalone binary, about 100 MB because it
carries the Bun runtime. It checks the download against `SHA256SUMS` and
installs to `~/.local/bin`. `DOWNLOADER_BIN_DIR` picks another directory,
`DOWNLOADER_VERSION` another release, and `DOWNLOADER_BINARY=1` the binary.

With Bun or npm, install the package tarball from a release:

```sh
bun add -g https://github.com/totallynotdavid/downloader/releases/download/downloader-cli-v0.3.0/downloader-cli.tgz
npm install -g https://github.com/totallynotdavid/downloader/releases/download/downloader-cli-v0.3.0/downloader-cli.tgz
```

To run it once without installing:

```sh
bunx --package https://github.com/totallynotdavid/downloader/releases/download/downloader-cli-v0.3.0/downloader-cli.tgz downloader @natgeo
```

Each
[`downloader-cli` release](https://github.com/totallynotdavid/downloader/releases)
attaches `downloader-cli.tgz`, the binaries as `downloader-<os>-<arch>.tar.gz`
for Linux and macOS on x64 and arm64, and `downloader-windows-x64.zip`.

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
