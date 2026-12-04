@totallynotdavid/downloader-cli 0.3.0 is out.

This release comes the same day as 0.2.0. It changes how the tool is installed,
not what it does.

The standalone binary is about 100 MB because it embeds the Bun runtime; the
tool itself is 80 KB. Most people who want this tool already have Node, so each
release now also attaches `downloader-cli.tgz`, a 33 KB package that holds the
tool as one Node script with no dependencies. It runs on Node 22.13 or newer. It
is not published to npm.

`install.sh` now installs that script when Node 22.13 or newer is on your
`PATH`, and the binary otherwise. `DOWNLOADER_BINARY=1` installs the binary
anyway.

With Bun or npm, install the tarball from its URL:

```sh
bun add -g https://github.com/totallynotdavid/downloader/releases/download/downloader-cli-v0.3.0/downloader-cli.tgz
npm install -g https://github.com/totallynotdavid/downloader/releases/download/downloader-cli-v0.3.0/downloader-cli.tgz
bunx --package https://github.com/totallynotdavid/downloader/releases/download/downloader-cli-v0.3.0/downloader-cli.tgz downloader @natgeo
```

The binaries and their asset names are unchanged.

## Known problems

None known.

## What to do

Run the install script again to move from the binary to the Node script:

```sh
curl -fsSL https://raw.githubusercontent.com/totallynotdavid/downloader/master/packages/cli/install.sh | sh
```

Report problems at https://github.com/totallynotdavid/downloader/issues.
