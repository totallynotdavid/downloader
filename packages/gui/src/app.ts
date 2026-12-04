import { mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, resolve as resolve_path } from "node:path";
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
import type { Emit, Handlers, Login, Target, Tile } from "./api.ts";
import { reveal } from "./desktop.ts";

const HISTORY_SHOWN = 100;

// The request handlers behind the page, with the state of one window: the
// folder it saves to and the account it is paging through.
export function create_app(emit: Emit, start_folder: string): Handlers {
  let folder = start_folder;
  let pager: Pager | undefined;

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
  // downloading stay clear of Instagram's rate limit. A post the history
  // holds with its files in the chosen folder is skipped before any request;
  // another folder gets a copy, as with the CLI's -o.
  async function save(urls: string[]) {
    const saved = await saved_posts();
    for (const url of urls) {
      const done = saved.get(history_key(url));
      if (done?.files.every((path) => dirname(path) === folder)) {
        emit("finished", { url, files: done.files.length, skipped: true });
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
                emit("progress", {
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
        // A post listed twice in one batch is saved once.
        saved.set(history_key(url), await remember(url, paths));
        emit("finished", { url, files: paths.length });
      } catch (e) {
        emit("finished", { url, files: 0, error: message(e) });
      }
    }
  }

  return {
    open: ({ target }) => open(target),
    more: async () => {
      if (!pager) return { posts: [], more: false };
      const posts = await tiles(await pager.more());
      return { posts, more: !pager.done };
    },
    download: async ({ urls }) => {
      void save(urls);
      return null;
    },
    folder: async () => folder,
    set_folder: async ({ path }) => {
      const chosen = resolve_path(path.replace(/^~(?=$|[\\/])/, homedir()));
      await mkdir(chosen, { recursive: true });
      folder = chosen;
      return folder;
    },
    history: async () => (await read_history()).slice(0, HISTORY_SHOWN),
    // Only a path the history recorded, so the page cannot point the file
    // manager anywhere else.
    reveal: async ({ path }) => {
      const known = (await read_history()).some((s) => s.files.includes(path));
      if (!known) throw new Error("That file is not in the history");
      reveal(path);
      return null;
    },
    session: async () => (await saved_username()) ?? null,
    login: ({ pasted }) => login(pasted),
    logout: async () => {
      await forget_session();
      return null;
    },
  };
}

async function tiles(posts: Post[]): Promise<Tile[]> {
  const saved = await saved_posts();
  return posts.map((p) => ({ ...p, saved: saved.has(history_key(p.url)) }));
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
    return { error: message(e) };
  }
}

function message(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
