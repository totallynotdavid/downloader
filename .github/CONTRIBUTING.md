# Contributing

## Setup

[mise](https://mise.jdx.dev) installs the pinned Bun, Node and oxfmt from
[`mise.toml`](../mise.toml). Every command below is a `package.json` script.

```sh
mise install
bun install --frozen-lockfile
```

## Checks

The repository is a Bun workspace. `apps/` holds what a user runs, `packages/`
the code the apps share:

- [`packages/core`](../packages/core) is the library,
  `@totallynotdavid/downloader`. It has no runtime dependencies.
- [`packages/shared`](../packages/shared) holds the accounts, session, config,
  download and history code of the apps. It is private.
- [`apps/cli`](../apps/cli) is the command line tool,
  `@totallynotdavid/downloader-cli`. It is private: its build bundles it and the
  library into one Node script with no runtime dependencies, and its release
  attaches that as a package tarball, beside standalone binaries that
  `bun build --compile` makes. It depends on the library through `workspace:*`
  and imports its built `dist/`.
- [`apps/windows`](../apps/windows) is the Windows app, in C# with the .NET SDK
  outside the Bun workspace. Its [readme](../apps/windows/readme.md) covers the
  build and the tests.

Run `bun run check` at the root before you commit. CI runs the same script on
every pull request. It lints the whole repository, then checks the library
before the tool, because the tool's typecheck reads the library's build.

```sh
bun run check      # lint, then typecheck, test and build each package
bun run fix        # safe oxlint fixes, then oxfmt formats every file
bun run test       # tests of every package
```

Inside a package, `bun run test` and `bun run build` run that package alone.

## Releases

The [release workflow](workflows/release.yml) releases one package when you push
a tag. The tag prefix names the package. `downloader-v1.3.0` publishes
`packages/core` to npm and creates its GitHub release. `downloader-cli-v0.3.0`
creates a GitHub release for `apps/cli` with `downloader-cli.tgz`, a compressed
binary for each target and a `SHA256SUMS` file.
[`install.sh`](../apps/cli/install.sh) and
[`install.ps1`](../apps/cli/install.ps1) install from those releases. The site
serves both at `https://downloader.rising.sh`. The workflow also runs on every
pull request to `master` and on manual runs. Those runs check both packages,
pack them and compile the binaries as a tag would, and skip only the npm publish
and the GitHub release.

To release a package:

1. Set `version` in its `package.json`.
2. Write its `release-notes.md`. The first line is
   `<package name> <version> is out.`
3. Open a pull request. The `release` workflow must pass. It fails if the notes
   do not match the version, if a check or the build fails, or if an environment
   the workflow names is missing.
4. Merge, then tag the merge commit and push the tag. The tag is the package
   name without its scope, then `-v<version>`.

The tool bundles the library the workspace holds, so the tool can be released
without a library release.

The workflow publishes the library with npm trusted publishing. It holds no npm
token. To set it up for a fork:

1. Create an environment named `publishing` in the repository settings under
   Environments.
2. On npmjs.com open the package, then Settings, then Trusted publisher, and
   choose GitHub Actions. Enter the repository owner, the repository name, the
   workflow filename `release.yml` and the environment `publishing`.

## Docs and site

[`docs/`](../docs/readme.md) holds the manual. `bun run site` builds it with
mdbook into `site/dist`, next to the two install scripts. The
[site workflow](workflows/site.yml) builds on every pull request that touches
those files and deploys to `downloader.rising.sh` on a push to `master`. The
deploy needs the repository secrets `CLOUDFLARE_API_TOKEN` and
`CLOUDFLARE_ACCOUNT_ID`.

## Code style

oxlint enforces lint rules and oxfmt enforces formatting for every file. The
rest is convention:

- Internal functions and variables use `snake_case`. Types and error classes use
  `PascalCase`.
- The public API (`resolve`, `listInstagramPosts`, `listFacebookPosts`) and
  third-party field names keep their own casing.
- Imports end in `.ts`.
- A comment states what the code cannot say. It carries no history.

## Commits

Write `area: summary`, then a blank line and the reason when the diff cannot
show it.

- `area` is one lowercase word for where the change is, such as `instagram`,
  `docs`, `test`, `ci` or `build`.
- `summary` starts with a lowercase imperative verb, such as `add`, `fix` or
  `remove`. It has no period.
- Put code, its tests, and the note that documents it in separate commits.

```text
instagram: add account post listing
```

## Where to read next

- [Manual](../docs/readme.md)
- [Architecture](../docs/architecture.md)
- [Writing an extractor](../docs/extractors.md)
- [Tests and cassettes](../docs/testing.md)
- [Live eval](../docs/eval.md)
- [Command line tool](../apps/cli/readme.md)
- [Windows app](../apps/windows/readme.md)
