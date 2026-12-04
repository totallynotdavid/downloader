import { homedir } from "node:os";
import { join } from "node:path";
import {
  BlockedError,
  getInstagramViewer,
  type Post,
  resolve,
} from "@totallynotdavid/downloader";
import {
  account,
  download,
  forget_session,
  history_key,
  Pager,
  pasted_cookies,
  read_history,
  remember,
  save_session,
  saved_posts,
  saved_username,
} from "@totallynotdavid/downloader-shared";
import { BrowserView, BrowserWindow, Utils } from "electrobun/main";
import type { DownloaderRPC, Login, Target, Tile } from "../shared/rpc.ts";

const HISTORY_SHOWN = 100;

let folder = join(homedir(), "Downloads");
let pager: Pager | undefined;

async function tiles(posts: Post[]): Promise<Tile[]> {
  const saved = await saved_posts();
  return posts.map((p) => ({ ...p, saved: saved.has(history_key(p.url)) }));
}

async function open(target: string): Promise<Target> {
  const acct = account(target);
  if (acct) {
    pager = new Pager(acct);
    const posts = await tiles(await pager.more());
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
// downloading stay clear of Instagram's rate limit. A post the history holds
// with its files on disk is skipped before any request.
async function save(urls: string[]) {
  const saved = await saved_posts();
  for (const url of urls) {
    const done = saved.get(history_key(url));
    if (done) {
      rpc.send.finished({ url, files: done.files.length, skipped: true });
      continue;
    }
    try {
      const media = await resolve(url);
      const paths: string[] = [];
      for (const item of media.urls) {
        const result = await download(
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
        paths.push(result.path);
      }
      await remember(url, paths);
      rpc.send.finished({ url, files: paths.length });
    } catch (e) {
      rpc.send.finished({
        url,
        files: 0,
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }
}

// Saves the session only after Instagram accepts it, the way the CLI's login
// does, so both read one checked auth file.
async function login(pasted: string): Promise<Login> {
  const cookies = pasted_cookies(pasted);
  if (!cookies["sessionid"]) {
    return { error: "Paste the sessionid cookie or a cookie export." };
  }
  try {
    const viewer = await getInstagramViewer({ cookies });
    await save_session(cookies, viewer.username);
    return { username: viewer.username };
  } catch (e) {
    if (e instanceof BlockedError) {
      return { error: "Instagram says that session is not signed in." };
    }
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

const rpc = BrowserView.defineRPC<DownloaderRPC>({
  maxRequestTime: 120_000,
  handlers: {
    requests: {
      open: ({ target }) => open(target),
      more: async () => {
        if (!pager) return { posts: [], more: false };
        const posts = await tiles(await pager.more());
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
      history: async () => (await read_history()).slice(0, HISTORY_SHOWN),
      reveal: ({ path }) => {
        Utils.showItemInFolder(path);
      },
      session: async () => (await saved_username()) ?? null,
      login: ({ pasted }) => login(pasted),
      logout: async () => {
        await forget_session();
      },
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
