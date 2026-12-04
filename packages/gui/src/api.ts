import type { Post } from "@totallynotdavid/downloader";
import type { Saved } from "@totallynotdavid/downloader-shared";

export type Item = { url: string; filename: string; type: string };

// A listed post, marked when the history holds it with its files on disk.
export type Tile = Post & { saved: boolean };

// What a pasted target turned into: one post's files, or an account's posts.
export type Target =
  | { kind: "post"; url: string; items: Item[] }
  | { kind: "account"; name: string; posts: Tile[]; more: boolean };

export type Progress = {
  url: string;
  filename: string;
  received: number;
  total: number | undefined;
};

export type Finished = {
  url: string;
  files: number;
  skipped?: boolean;
  error?: string;
};

export type Login = { username: string } | { error: string };

// What the page asks the local server, by name.
export type Requests = {
  open: { params: { target: string }; response: Target };
  more: { params: {}; response: { posts: Tile[]; more: boolean } };
  // Starts the downloads and answers at once; progress arrives as events.
  download: { params: { urls: string[] }; response: null };
  folder: { params: {}; response: string };
  set_folder: { params: { path: string }; response: string };
  history: { params: {}; response: Saved[] };
  reveal: { params: { path: string }; response: null };
  // The saved session's account, "" when it has no name, or null.
  session: { params: {}; response: string | null };
  login: { params: { pasted: string }; response: Login };
  logout: { params: {}; response: null };
};

// What the server pushes to the page.
export type Events = {
  progress: Progress;
  finished: Finished;
};

export type Handlers = {
  [K in keyof Requests]: (
    params: Requests[K]["params"],
  ) => Promise<Requests[K]["response"]>;
};

export type Emit = <K extends keyof Events>(name: K, data: Events[K]) => void;
