// Builds the site into site/dist: the manual from docs/, rendered by mdBook,
// beside the two install scripts the install command downloads.
import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

const repo = join(import.meta.dir, "..");
const site = import.meta.dir;
const src = join(site, "src");
const dist = join(site, "dist");
const blob = "https://github.com/totallynotdavid/downloader/blob/master/";

await rm(src, { recursive: true, force: true });
await rm(dist, { recursive: true, force: true });
await mkdir(src, { recursive: true });

// A link out of docs/ points at repository files, which the site does not
// serve, so it becomes a link to the file on GitHub.
for (const name of await readdir(join(repo, "docs"))) {
  const text = await readFile(join(repo, "docs", name), "utf8");
  await writeFile(join(src, name), text.replaceAll("](../", `](${blob}`));
}

// The manual's index is the list in docs/readme.md; it becomes the sidebar.
const index = await readFile(join(repo, "docs", "readme.md"), "utf8");
const chapters = [...index.matchAll(/^\d+\. \[([^\]]+)\]\(\.\/([^)]+)\)/gm)];
if (chapters.length === 0) throw new Error("docs/readme.md lists no pages");
await writeFile(
  join(src, "SUMMARY.md"),
  [
    "# Summary",
    "[Manual](readme.md)",
    ...chapters.map(([, title, file]) => `- [${title}](${file})`),
    "",
  ].join("\n"),
);

const book = Bun.spawnSync(["mdbook", "build", site], {
  stdio: ["inherit", "inherit", "inherit"],
});
if (book.exitCode !== 0) throw new Error("mdbook build failed");

await cp(join(repo, "apps/cli/install.sh"), join(dist, "install.sh"));
await cp(join(repo, "apps/cli/install.ps1"), join(dist, "install.ps1"));
await writeFile(
  join(dist, "_headers"),
  "/install.sh\n  Content-Type: text/plain; charset=utf-8\n/install.ps1\n  Content-Type: text/plain; charset=utf-8\n",
);
