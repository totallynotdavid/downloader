@totallynotdavid/downloader-cli 0.1.0 is out.

This is the first release of `downloader`, a command line tool built on
`@totallynotdavid/downloader`. It saves the media of a public post from
Instagram, TikTok, YouTube, X, Reddit, Facebook, Pinterest or Imgur.

`downloader <url>` saves each media item to the current directory, or the one
given with `-o`. A file that already exists is skipped. A download is written to
a `.part` file and renamed when complete, and an expired media URL is resolved
once more.

`downloader @user` lists an Instagram account's posts in a checkbox picker.
"Load more posts…" fetches the next page and keeps the checked posts. Only the
checked posts are resolved and downloaded. Scripts choose with `--all`,
`--limit <n>` or `--pick 1,4-6`, and `--list` prints the numbered posts.

No login is needed. When Instagram refuses anonymous access, `downloader login`
saves a session from a pasted `sessionid`, a `cookies.txt` file or stdin, and
checks it first. The tool tries each request without the session and uses it
only after a refusal. `whoami` and `logout` check and delete it. The session is
stored in `auth.json` with mode `0600`.

Data goes to stdout and everything else to stderr. `--json` prints one envelope
for scripts. Exit code 1 means a failed request, 2 a usage error.

## Known problems

Instagram can block anonymous requests from datacenter IPs. Log in, or retry
from a residential network.

## What to do

Download the binary for your system from the assets below, make it executable,
and put it on your `PATH`. It needs no Node or Bun. Check it against
`SHA256SUMS`. Report problems at
https://github.com/totallynotdavid/downloader/issues.
