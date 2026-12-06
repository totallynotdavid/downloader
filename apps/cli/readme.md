# @totallynotdavid/downloader-cli

`downloader` saves the media of a public post from Instagram, TikTok, YouTube,
X, Reddit, Facebook, Pinterest or Imgur to the current directory. Pass `@user`
or a Facebook page URL to pick posts from an account, or your own
`instagram.com/<you>/saved/` URL to download your saved posts. Public posts need
no login.

```sh
curl -fsSL https://downloader.rising.sh/install.sh | sh
```

On Windows, in PowerShell: `irm https://downloader.rising.sh/install.ps1 | iex`

```sh
downloader https://www.instagram.com/p/Df147tCiAyB/
```

## Features

- `downloader @natgeo` opens a picker over the account's posts. `--all`,
  `--limit <n>`, `--pick 1,4-6` and `--list` choose posts without a prompt.
- `downloader <url> <url>...` downloads several posts, and
  `downloader - < urls.txt` reads them from a file. A failed post does not stop
  the others.
- `-o <dir>` saves into a directory. Existing files are skipped, and an
  interrupted download resumes.
- `downloader login` saves an Instagram session for saved posts, comments,
  private accounts and blocked networks.
- `--json` prints one result envelope on stdout for scripts.

The [manual](https://downloader.rising.sh) covers every command.
`downloader --help` and `downloader <command> --help` list every flag.
[Contributing](https://github.com/totallynotdavid/downloader/blob/master/.github/CONTRIBUTING.md)
covers setup and checks.

## License

MIT
