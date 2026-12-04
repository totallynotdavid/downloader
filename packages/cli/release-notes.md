@totallynotdavid/downloader-cli 0.4.0 is out.

This release follows 0.3.0 by a few hours. It adds three things a user will
notice; nothing breaks.

`downloader login --browser firefox` reads the Instagram session from a browser
that is signed in to instagram.com, so you no longer copy the `sessionid` out of
the developer tools. It works with `firefox`, `chrome`, `chromium`, `brave` and
`edge`. Firefox works on every system. The Chromium browsers work on Linux and
macOS, where the tool decrypts their cookies with the keyring or Keychain
password. On Windows those browsers encrypt cookies with a key only they can
read, so the command says so and points to Firefox or `--cookies`.

`downloader @user --all` used to list the whole account before it downloaded
anything. A large account waited minutes for the first file, and a block late in
the listing lost everything. It now downloads each page of posts as it arrives.
`--limit` lists no page past the posts it needs.

Once a day, a run in a terminal asks GitHub for the newest `downloader-cli`
release and ends with a notice when one is newer. The check gives up after 1.5
seconds, never runs with `--json`, `--help` or `--version`, and
`DOWNLOADER_NO_UPDATE_CHECK=1` turns it off.

The readme now documents one install command, `install.sh`. The tarball and the
binaries stay on the release under the same names. The rest is tests.

## Known problems

None known.

## What to do

Run the install script again:

```sh
curl -fsSL https://raw.githubusercontent.com/totallynotdavid/downloader/master/packages/cli/install.sh | sh
```

On Windows, download `downloader-windows-x64.zip` from the release. Report
problems at https://github.com/totallynotdavid/downloader/issues.
