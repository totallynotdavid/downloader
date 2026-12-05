import { BlockedError, type Post } from "@totallynotdavid/downloader";
import type { Account } from "./accounts.ts";
import { debug } from "./log.ts";
import {
  type Cookies,
  required_cookies,
  saved_cookies,
  session_refused,
} from "./session.ts";

// Pages through an account's posts. An Instagram listing starts anonymous and
// switches to the saved session on the first block; a private listing starts
// with the saved session. Signed-in cursors are not
// interchangeable with anonymous ones, so a switch restarts from the top and
// skips posts already seen. posts holds only the posts keep accepts, so a
// filter that matches rarely can read many pages per call.
export class Pager {
  readonly posts: Post[] = [];
  done = false;
  cookies: Cookies | undefined;
  private cursor: string | undefined;
  private readonly seen = new Set<string>();

  readonly account: Account;
  private readonly keep: (post: Post) => boolean;

  constructor(account: Account, keep: (post: Post) => boolean = () => true) {
    this.account = account;
    this.keep = keep;
  }

  async more(): Promise<Post[]> {
    while (!this.done) {
      const page = await this.page();
      this.cursor = page.cursor;
      this.done = !page.cursor;
      const fresh = page.posts.filter((p) => !this.seen.has(p.shortcode));
      for (const post of fresh) this.seen.add(post.shortcode);
      const kept = fresh.filter(this.keep);
      this.posts.push(...kept);
      if (kept.length) return kept;
    }
    return [];
  }

  // Loads pages until at least count posts are known or the account ends.
  async fill(count: number): Promise<void> {
    while (this.posts.length < count && !this.done) await this.more();
  }

  private async page() {
    const { handle, list, platform, private: needs_session } = this.account;
    const options = (cursor: string | undefined) => ({
      ...(cursor ? { cursor } : {}),
      ...(this.cookies ? { cookies: this.cookies } : {}),
    });
    if (needs_session) {
      this.cookies ??= await required_cookies();
      return list(handle, options(this.cursor)).catch(session_refused);
    }
    try {
      return await list(handle, options(this.cursor));
    } catch (e) {
      // The saved session is an Instagram one.
      if (platform !== "instagram") throw e;
      if (this.cookies || !(e instanceof BlockedError)) throw e;
      const saved = await saved_cookies();
      if (!saved) throw e;
      debug("anonymous listing was refused; switching to the saved session");
      this.cookies = saved;
      return list(handle, options(undefined)).catch(session_refused);
    }
  }
}
