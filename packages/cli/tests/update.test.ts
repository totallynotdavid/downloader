import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "bun:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pkg from "../package.json" with { type: "json" };

const { main } = await import("../src/main.ts");

const root = await mkdtemp(join(tmpdir(), "downloader-update-"));
const config_path = join(root, "config.json");
const [major, minor] = pkg.version.split(".").map(Number);
const next = `${major}.${(minor as number) + 1}.0`;

let requests = 0;
let reply: () => Response;

// Every test file shares this process, so the terminal, environment and
// fetch this file fakes are put back when it ends.
const env = { ...process.env };
const real_fetch = globalThis.fetch;
const tty = { stdin: process.stdin.isTTY, stderr: process.stderr.isTTY };

beforeAll(() => {
  process.env["DOWNLOADER_CONFIG_DIR"] = root;
  process.env["NO_COLOR"] = "1";
  delete process.env["CI"];
  delete process.env["DOWNLOADER_NO_UPDATE_CHECK"];
  // The notice is for a person at a terminal.
  process.stdin.isTTY = true;
  process.stderr.isTTY = true;
  globalThis.fetch = (async () => {
    requests++;
    return reply();
  }) as unknown as typeof fetch;
});

afterAll(async () => {
  process.env = env;
  process.stdin.isTTY = tty.stdin;
  process.stderr.isTTY = tty.stderr;
  globalThis.fetch = real_fetch;
  await rm(root, { recursive: true, force: true });
});

const releases =
  (...tags: string[]) =>
  () =>
    Response.json(tags.map((tag_name) => ({ tag_name })));

beforeEach(async () => {
  requests = 0;
  reply = releases(
    "downloader-v9.0.0",
    `downloader-cli-v${next}`,
    `downloader-cli-v${pkg.version}`,
  );
  await writeFile(config_path, JSON.stringify({ welcomed: true }));
});

// whoami without a session fails fast and offline, so the run shows only
// what the update check adds.
async function run(...args: string[]) {
  const chunks: string[] = [];
  const write = process.stderr.write;
  process.stderr.write = ((chunk: string) => {
    chunks.push(chunk);
    return true;
  }) as typeof process.stderr.write;
  try {
    const code = await main(["whoami", ...args]);
    return { code, stderr: chunks.join("") };
  } finally {
    process.stderr.write = write;
  }
}

async function saved() {
  return JSON.parse(await readFile(config_path, "utf8"));
}

describe("update notice", () => {
  test("names the newest cli release, not the library's", async () => {
    const { code, stderr } = await run();
    expect(code).toBe(1);
    expect(stderr).toContain(`Update available: ${pkg.version} → ${next}`);
    expect(stderr).toContain("install.sh | sh");
    expect((await saved()).update.latest).toBe(next);
  });

  test("asks GitHub at most once a day", async () => {
    await run();
    const { stderr } = await run();
    expect(requests).toBe(1);
    expect(stderr).toContain(`→ ${next}`);
  });

  test("stays quiet when the running version is the newest", async () => {
    reply = releases(`downloader-cli-v${pkg.version}`);
    const { stderr } = await run();
    expect(stderr).not.toContain("Update available");
  });

  test("a failed check keeps the exit code and waits a day", async () => {
    reply = () => new Response("", { status: 503 });
    const { code, stderr } = await run();
    expect(code).toBe(1);
    expect(stderr).not.toContain("Update available");
    await run();
    expect(requests).toBe(1);
  });

  test("a corrupt config does not break the command", async () => {
    await writeFile(config_path, "{");
    const { code } = await run("--json");
    expect(code).toBe(1);
  });

  test("--json skips the check", async () => {
    await run("--json");
    expect(requests).toBe(0);
  });
});
