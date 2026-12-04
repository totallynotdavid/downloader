import { isAbsolute } from "node:path";
import type { Post } from "@totallynotdavid/downloader";
import {
  account,
  type Cookies,
  forget_session,
  history_key,
  Pager,
  pasted_cookies,
  read_history,
  save_session,
  saved_posts,
  saved_username,
} from "@totallynotdavid/downloader-shared";
import { UsageError } from "../args.ts";
import { check_session } from "../commands/auth.ts";
import { CliError } from "../errors.ts";
import { resolve_url, save_media, saved_in } from "../fetch-media.ts";
import type { Emit, Handlers, Tile } from "./protocol.ts";

const HISTORY_LIMIT = 100;

// The engine behind the desktop app. It holds what outlives one call: the
// open listings, the download line and the session a download switched to.
// The window's state (folder, selection, queue) belongs to the app.
export function create_engine(emit: Emit): Handlers {
  const listings = new Map<number, Pager>();
  let next_listing = 1;
  // One download at a time, as the CLI does, keeps listing and downloading
  // clear of Instagram's rate limit.
  let line: Promise<unknown> = Promise.resolve();
  let session: Cookies | undefined;

  function pager(listing: number): Pager {
    const found = listings.get(listing);
    if (!found) throw new UsageError(`No listing ${listing}`);
    return found;
  }

  async function save(url: string, folder: string, id: unknown) {
    if (!isAbsolute(folder)) {
      throw new UsageError(`The folder must be an absolute path: ${folder}`);
    }
    const kept = await saved_in(url, folder, await saved_posts());
    if (kept) {
      return { url, files: kept.files.map((f) => f.path), skipped: true };
    }
    const { media, cookies } = await resolve_url(url, session);
    session = cookies ?? session;
    const saved = await save_media(url, media, folder, cookies, (filename) => ({
      progress: (received, total) =>
        emit("progress", { id, filename, received, total }),
      done: () => {},
    }));
    return { url, files: saved.files.map((f) => f.path), skipped: false };
  }

  return {
    resolve: async ({ url }) => {
      const { media, cookies } = await resolve_url(url, session);
      session = cookies ?? session;
      return { url, platform: media.meta.platform, items: media.urls };
    },
    list: async ({ target }) => {
      const acct = account(target);
      if (!acct) throw new UsageError(`Not an account: ${target}`);
      const listing = next_listing++;
      const opened = new Pager(acct);
      listings.set(listing, opened);
      const posts = await tiles(await opened.more());
      return {
        listing,
        name: acct.name,
        platform: acct.platform,
        posts,
        more: !opened.done,
      };
    },
    more: async ({ listing }) => {
      const open = pager(listing);
      const posts = await tiles(await open.more());
      return { posts, more: !open.done };
    },
    download: ({ url, folder }, id) => {
      const job = line.then(() => save(url, folder, id));
      line = job.catch(() => {});
      return job;
    },
    history: async ({ limit }) =>
      (await read_history()).slice(0, limit ?? HISTORY_LIMIT),
    session: async () => (await saved_username()) ?? null,
    login: async ({ pasted }) => {
      const cookies = pasted_cookies(pasted);
      if (!cookies["sessionid"]) {
        throw new CliError(
          "no_session",
          "Paste the sessionid cookie or a cookie export",
        );
      }
      const viewer = await check_session(
        cookies,
        "That session is not signed in",
      );
      await save_session(cookies, viewer.username);
      session = undefined;
      return { username: viewer.username };
    },
    logout: async () => {
      await forget_session();
      session = undefined;
      return null;
    },
  };
}

async function tiles(posts: Post[]): Promise<Tile[]> {
  const saved = await saved_posts();
  return posts.map((p) => ({ ...p, saved: saved.has(history_key(p.url)) }));
}
