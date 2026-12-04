import {
  BlockedError,
  listInstagramPosts,
  type Post,
} from "@totallynotdavid/downloader";
import { debug } from "./output.ts";
import { type Cookies, saved_cookies, session_refused } from "./session.ts";

// Pages through an account's posts. Starts anonymous and switches to the
// saved session on the first block. Signed-in cursors are not interchangeable
// with anonymous ones, so a switch restarts from the top and skips posts
// already seen.
export class Pager {
  readonly posts: Post[] = [];
  done = false;
  cookies: Cookies | undefined;
  private cursor: string | undefined;
  private readonly seen = new Set<string>();

  readonly handle: string;

  constructor(handle: string) {
    this.handle = handle;
  }

  async more(): Promise<Post[]> {
    while (!this.done) {
      const page = await this.page();
      this.cursor = page.cursor;
      this.done = !page.cursor;
      const fresh = page.posts.filter((p) => !this.seen.has(p.shortcode));
      for (const post of fresh) {
        this.seen.add(post.shortcode);
        this.posts.push(post);
      }
      if (fresh.length) return fresh;
    }
    return [];
  }

  // Loads pages until at least count posts are known or the account ends.
  async fill(count: number): Promise<void> {
    while (this.posts.length < count && !this.done) await this.more();
  }

  private async page() {
    const options = (cursor: string | undefined) => ({
      ...(cursor ? { cursor } : {}),
      ...(this.cookies ? { cookies: this.cookies } : {}),
    });
    try {
      return await listInstagramPosts(this.handle, options(this.cursor));
    } catch (e) {
      if (this.cookies || !(e instanceof BlockedError)) throw e;
      const saved = await saved_cookies();
      if (!saved) throw e;
      debug("anonymous listing was refused; switching to the saved session");
      this.cookies = saved;
      return listInstagramPosts(this.handle, options(undefined)).catch(
        session_refused,
      );
    }
  }
}
