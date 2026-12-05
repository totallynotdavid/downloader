# Usage

## Download a post

```sh
downloader https://youtu.be/dQw4w9WgXcQ -o videos
```

`downloader <url>` resolves the post and saves each media item into the
directory given by `-o`, or the current directory. A file that already exists is
skipped. A post the history records with its files still in that directory is
skipped before any request; another directory gets a copy. A download is written
to `<name>.part` and renamed when complete. A failed download keeps its `.part`,
and the next run asks the server for the rest; a server that cannot send a range
sends the whole file again. When the media host refuses an expired URL, the post
is resolved once more. A download fails when the server sends nothing for 30
seconds.

## Download several posts

```sh
downloader https://www.instagram.com/p/Df147tCiAyB/ https://youtu.be/dQw4w9WgXcQ
downloader - < urls.txt
```

Each URL is downloaded in turn. `-` reads URLs from stdin, one per line, and
skips blank lines and lines that start with `#`. The first download starts
before stdin ends.

A post that fails to resolve or download is reported, and the rest still
download; the command then exits 1. A block, a rate limit or a refused session
stops the run, since every later post would fail the same way.

## Pick posts from an account

```sh
downloader @natgeo
downloader https://www.instagram.com/natgeo/
downloader https://www.facebook.com/natgeo
```

`@user` and an Instagram profile URL list an Instagram account. A Facebook page
or profile URL lists that account: `facebook.com/<name>`, a tab such as
`/<name>/videos`, `/profile.php?id=<id>` or `/people/<name>/<id>`. A post, photo
or video URL downloads that post instead. Facebook lists only posts with a photo
or video of their own; shares and text posts are left out.

In a terminal this opens a checkbox list of the newest posts. "Load more posts…"
fetches the next page and keeps what is already checked. Only the checked posts
are resolved and downloaded.

Without a terminal, or with `--json`, choose the posts with a flag:

| Flag            | Downloads                                                      |
| --------------- | -------------------------------------------------------------- |
| `--all`         | Every post.                                                    |
| `--limit <n>`   | The newest `n` posts.                                          |
| `--pick <list>` | Posts by number, as `--list` prints them: `1,3,5-8`.           |
| `--list`        | Nothing. Prints the newest posts with their numbers and exits. |

The command fails with a usage error when none of them is given and no picker
can open.

`--type` and `--author` narrow the listing before any of these apply, so
`--list` numbers, `--pick` and `--limit` count only matching posts. `--type`
takes `photo`, `video` or `album`; an album holding a video is still an album.
`--author` takes account names, with or without `@`. Both take a comma list. A
filter that matches rarely reads many pages before the first post shows.

```sh
downloader https://www.instagram.com/<you>/saved/ --all --type video
downloader https://www.instagram.com/<you>/saved/ --list --author natgeo,nasa
```

`--all` and `--limit` download each page of posts as it arrives, so the first
files land before the account is fully listed. A failed post is handled as in
[Download several posts](#download-several-posts).

## Download your saved posts

```sh
downloader https://www.instagram.com/<you>/saved/all-posts/ --all -o saved
```

`instagram.com/<you>/saved/` and its `all-posts` tab list the posts the account
saved, newest save first, with the same picker and flags as an account. Only the
account itself can see them, so this target uses the saved session from the
first request and fails with `not_logged_in` without one. A URL that names a
different account than the session fails with `login_required`. The saved feed
already holds each post's media, so a saved post downloads without a second
request.

```sh
downloader https://www.instagram.com/<you>/saved/<name>/<id>/ --all -o trips
```

A named collection lists only its posts. Copy its URL from the Saved page in the
browser: the URL ends in the collection's ID.

## Read a post's comments

```sh
downloader comments https://www.instagram.com/p/Df147tCiAyB/
downloader comments https://www.instagram.com/p/Df147tCiAyB/ --replies --json > comments.json
```

`comments` prints one line per comment, `@author: text`. Instagram shows
comments only to a signed-in viewer, so the command uses the saved session and
fails with `not_logged_in` without one. `--replies` also reads the replies to
each comment and prints them indented under it. `--limit <n>` stops after n
top-level comments. With `--json`, `data` holds the comments in the same order,
each with `id`, `author`, `text`, `timestamp`, `likes`, `replies` and, for a
reply, `parent`.

## Keep post metadata

```sh
downloader @natgeo --limit 5 --metadata -o natgeo
```

`--metadata` appends one JSON line per downloaded post to `posts.jsonl` in the
output directory. A line holds `url`, `author`, `platform`, `description` (the
caption), `timestamp` in Unix seconds, the counts the platform returned
(`likes`, `comments`, `views`, `shares`, `reposts`), `files` and `saved_at`.
Counts change over time, and `saved_at` dates them. A post already in the
download history is skipped and writes no line. `get` and account listings take
the flag.

## Log in to Instagram

```sh
downloader login
```

The command prints where to find the `sessionid` cookie, reads it from a hidden
prompt, checks it with Instagram and saves it. Other inputs:

```sh
downloader login --browser firefox
downloader login --cookies cookies.txt
pbpaste | downloader login
```

`--browser` reads the Instagram cookies from a browser signed in to
instagram.com: `firefox`, `chrome`, `chromium`, `brave` or `edge`. When several
profiles are signed in, the one whose cookies changed last wins. Firefox works
on every system. Chromium browsers work on Linux and macOS: on Linux the
password comes from the keyring through `secret-tool`, on macOS from the
Keychain, which may ask for permission. On Windows they encrypt cookies with a
key only the browser can read, so use Firefox or `--cookies` there.

`--cookies` reads a Netscape `cookies.txt` or a JSON export from a browser
extension. Piped input is the `sessionid` value.

Requests go out without the session first, and Facebook requests never use it.
The saved session is used only when Instagram refuses an anonymous request,
which happens on blocked networks and for private accounts. When Instagram
refuses the saved session as well, the command fails with `session_refused`; run
`downloader login` again. Treat the session as a password: anyone who holds it
can act as the account.

`downloader whoami` prints the account of the saved session. `downloader logout`
deletes it.

## Output

Progress, prompts and errors go to stderr. Data goes to stdout: the post list of
`--list`, the account of `whoami`. `--json` prints one envelope on stdout and
turns prompts off:

```json
{ "ok": true, "data": [], "meta": {} }
{ "ok": false, "error": { "code": "not_logged_in", "message": "No Instagram session is saved", "hint": "Run downloader login." } }
```

For several URLs and for an account, `meta.failed` lists each post that failed
with its `url`, `code` and `message`. For an account, `meta.user` names the
account and `meta.platform` is `instagram` or `facebook`.

An error names the host that failed, never the full URL: media URLs carry signed
tokens. A site that wants a signed-in user fails with `login_required`, and one
that refuses the request fails with `refused`.

`NO_COLOR` turns colors off. `--debug`, or `DOWNLOADER_DEBUG=1`, prints each
request as method, host, path, status and time, without the query string. A
prompt opens only when stdin and stderr are terminals and `CI` is unset.

## Updates

Once a day, a run in a terminal asks GitHub for the newest `downloader-cli`
release. When it is newer than the running version, the run ends with a notice
and the command that installs it. The check gives up after 1.5 seconds, and runs
with `--json`, `--help` or `--version` skip it. `DOWNLOADER_NO_UPDATE_CHECK=1`
turns it off.

## Exit codes

| Code  | Meaning                                                      |
| ----- | ------------------------------------------------------------ |
| `0`   | Success.                                                     |
| `1`   | A request failed: network, block, missing post, parse error. |
| `2`   | Usage error or unsupported URL.                              |
| `130` | The prompt was cancelled.                                    |

## Config directory

The tool keeps `config.json`, `auth.json` and `history.jsonl` in
`$XDG_CONFIG_HOME/downloader`, which defaults to `~/.config/downloader`, or
`%APPDATA%\downloader` on Windows. `DOWNLOADER_CONFIG_DIR` overrides the path.
`auth.json` holds the session with mode `0600`. `history.jsonl` holds one line
per downloaded post: its URL, its files and the time.
