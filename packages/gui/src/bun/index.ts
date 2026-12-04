import { homedir } from "node:os";
import { join } from "node:path";
import { resolve } from "@totallynotdavid/downloader";
import { BrowserView, BrowserWindow, Utils } from "electrobun/main";
import { account } from "../../../cli/src/accounts.ts";
import { download } from "../../../cli/src/download.ts";
import { Pager } from "../../../cli/src/pager.ts";
import type { DownloaderRPC, Target } from "../shared/rpc.ts";

let folder = join(homedir(), "Downloads");
let pager: Pager | undefined;

async function open(target: string): Promise<Target> {
  const acct = account(target);
  if (acct) {
    pager = new Pager(acct);
    const posts = await pager.more();
    return { kind: "account", name: acct.name, posts, more: !pager.done };
  }
  const media = await resolve(target);
  return {
    kind: "post",
    url: target,
    items: media.urls.map((u) => ({
      url: u.url,
      filename: u.filename,
      type: u.type,
    })),
  };
}

// Downloads posts one at a time, the way the CLI does, so listing and
// downloading stay clear of Instagram's rate limit.
async function save(urls: string[]) {
  for (const url of urls) {
    try {
      const media = await resolve(url);
      for (const item of media.urls) {
        await download(
          {
            url: item.url,
            filename: item.filename,
            headers: media.headers,
            on_progress: (received, total) =>
              rpc.send.progress({
                url,
                filename: item.filename,
                received,
                total,
              }),
          },
          folder,
        );
      }
      rpc.send.finished({ url, files: media.urls.length });
    } catch (e) {
      rpc.send.finished({
        url,
        files: 0,
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }
}

const rpc = BrowserView.defineRPC<DownloaderRPC>({
  maxRequestTime: 120_000,
  handlers: {
    requests: {
      open: ({ target }) => open(target),
      more: async () => {
        if (!pager) return { posts: [], more: false };
        const posts = await pager.more();
        return { posts, more: !pager.done };
      },
      download: ({ urls }) => {
        void save(urls);
      },
      choose_folder: async () => {
        const [chosen] = await Utils.openFileDialog({
          startingFolder: folder,
          canChooseFiles: false,
          canChooseDirectory: true,
          allowsMultipleSelection: false,
        });
        if (chosen) folder = chosen;
        return folder;
      },
      folder: () => folder,
    },
    messages: {},
  },
});

export const window = new BrowserWindow({
  title: "downloader",
  url: "views://mainview/index.html",
  rpc,
  frame: { width: 960, height: 720, x: 120, y: 80 },
});
