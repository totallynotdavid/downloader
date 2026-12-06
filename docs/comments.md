# Read a post's comments

```sh
downloader comments https://www.instagram.com/p/Df147tCiAyB/
downloader comments https://www.instagram.com/p/Df147tCiAyB/ --replies --json > comments.json
```

`comments` prints one line per comment, `@author: text`. Instagram shows
comments only to a signed-in viewer, so the command uses the saved session and
fails with `not_logged_in` without one. See [Log in](login.md).

| Flag          | Effect                                                       |
| ------------- | ------------------------------------------------------------ |
| `--replies`   | Reads the replies to each comment and indents them under it. |
| `--limit <n>` | Stops after `n` top-level comments.                          |

With `--json`, `data` holds the comments in the same order, each with `id`,
`author`, `text`, `timestamp`, `likes`, `replies` and, for a reply, `parent`.
