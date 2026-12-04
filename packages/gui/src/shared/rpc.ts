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

export type DownloaderRPC = {
  bun: {
    requests: {
      open: { params: { target: string }; response: Target };
      more: { params: {}; response: { posts: Tile[]; more: boolean } };
      download: { params: { urls: string[] }; response: void };
      choose_folder: { params: {}; response: string };
      folder: { params: {}; response: string };
      history: { params: {}; response: Saved[] };
      reveal: { params: { path: string }; response: void };
      // The saved session's account, "" when it has no name, or null.
      session: { params: {}; response: string | null };
      login: { params: { pasted: string }; response: Login };
      logout: { params: {}; response: void };
    };
    messages: {};
  };
  webview: {
    requests: {};
    messages: {
      progress: Progress;
      finished: Finished;
    };
  };
};
