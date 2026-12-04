@totallynotdavid/downloader-cli 0.2.0 is out.

This release comes a day after 0.1.0. It makes the download smaller, adds an
install script and fixes three defects.

The binaries now ship compressed: `downloader-<os>-<arch>.tar.gz` for Linux and
macOS, `downloader-windows-x64.zip` for Windows. The Linux x64 download drops
from 109 MB to 51 MB, macOS arm64 from 89 MB to 40 MB. Unpacked, the binary is
still about 100 MB, because it carries the Bun runtime; the tool's own code is
82 KB.

`install.sh` installs the newest binary for Linux or macOS into `~/.local/bin`
and checks it against `SHA256SUMS`:

```sh
curl -fsSL https://raw.githubusercontent.com/totallynotdavid/downloader/master/packages/cli/install.sh | sh
```

`downloader @user --all`, `--limit` and `--pick` no longer stop at the first
post that fails. The failed post is reported, the others download, and the
command exits 1. `--json` lists the failures in `meta.failed`. A block, a rate
limit or a refused session still stops the run.

A filename that a site's data supplies is reduced to a single safe path segment,
so a file is always written inside the `-o` directory.

When Instagram refuses the saved session as well as the anonymous request, the
error is now `session_refused` with a hint to log in again, instead of the
anonymous block hint.

## Breaking changes

The release assets changed name and format. A script that downloaded
`downloader-linux-x64` must fetch `downloader-linux-x64.tar.gz` and unpack it:

```sh
# 0.1.0
curl -fLo downloader .../downloader-cli-v0.1.0/downloader-linux-x64
# 0.2.0
curl -fL .../downloader-cli-v0.2.0/downloader-linux-x64.tar.gz | tar -xz
```

## Known problems

None known.

## What to do

Run the install script, or download the archive for your system from the assets
below and put `downloader` on your `PATH`. Report problems at
https://github.com/totallynotdavid/downloader/issues.
