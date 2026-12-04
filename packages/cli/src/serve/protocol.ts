import type { MediaItem, Post } from "@totallynotdavid/downloader";
import type { Saved } from "@totallynotdavid/downloader-shared";

// Version of the line protocol. A client refuses a server whose ready line
// names another version.
export const PROTOCOL = 1;

// A listed post, marked when the history holds it with its files on disk.
export type Tile = Post & { saved: boolean };

// What a client may ask, by method name.
export type Requests = {
  resolve: {
    params: { url: string };
    response: { url: string; platform: string; items: MediaItem[] };
  };
  // Opens a listing of an account. more pages through it by its id.
  list: {
    params: { target: string };
    response: {
      listing: number;
      name: string;
      platform: string;
      posts: Tile[];
      more: boolean;
    };
  };
  more: {
    params: { listing: number };
    response: { posts: Tile[]; more: boolean };
  };
  // Answers when the post is saved. Downloads run one at a time in the order
  // they arrive; progress events carry the request's id.
  download: {
    params: { url: string; folder: string };
    response: { url: string; files: string[]; skipped: boolean };
  };
  history: { params: { limit?: number }; response: Saved[] };
  // The saved session's account, "" when it has no name, or null.
  session: { params: {}; response: string | null };
  login: { params: { pasted: string }; response: { username: string } };
  logout: { params: {}; response: null };
};

export type Events = {
  ready: { protocol: number };
  progress: {
    id: unknown;
    filename: string;
    received: number;
    total: number | undefined;
  };
};

export type Emit = <K extends keyof Events>(event: K, data: Events[K]) => void;

// A handler also gets the id of the request it answers, for its events.
export type Handlers = {
  [K in keyof Requests]: (
    params: Requests[K]["params"],
    id: unknown,
  ) => Promise<Requests[K]["response"]>;
};
