# Instructions

This is a Bun workspace. `packages/core` is a TypeScript library that resolves
social post URLs to direct media URLs, and `packages/shared` holds the session,
config, download and history code both apps use. `apps/cli` is the command line
tool and `apps/windows` the C# Windows app that drives it. Development uses Bun
as the runtime and test runner.

The rules live in the documents below. Read the one that matches the task and do
not copy its rules here.

- Setup, checks, code style and commit rules:
  [CONTRIBUTING.md](./CONTRIBUTING.md)
- Manual index: [docs/readme.md](../docs/readme.md)
- Adding or changing an extractor: [docs/extractors.md](../docs/extractors.md)
- Tests, cassettes and recording: [docs/testing.md](../docs/testing.md)
- Fixture output and live checks: [docs/eval.md](../docs/eval.md)
- Error types: [docs/errors.md](../docs/errors.md)
- Instagram: [docs/instagram.md](../docs/instagram.md)
- Command line tool: [apps/cli/readme.md](../apps/cli/readme.md)
- Windows app: [apps/windows/readme.md](../apps/windows/readme.md)

Run `bun run check` at the root before you finish.
