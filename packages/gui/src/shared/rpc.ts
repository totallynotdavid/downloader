import type { Post } from "@totallynotdavid/downloader";

export type Item = { url: string; filename: string; type: string };

// What a pasted target turned into: one post's files, or an account's posts.
export type Target =
  | { kind: "post"; url: string; items: Item[] }
  | { kind: "account"; name: string; posts: Post[]; more: boolean };

export type Progress = {
  url: string;
  filename: string;
  received: number;
  total: number | undefined;
};

export type Finished = {
  url: string;
  files: number;
  error?: string;
};

export type DownloaderRPC = {
  bun: {
    requests: {
      open: { params: { target: string }; response: Target };
      more: { params: {}; response: { posts: Post[]; more: boolean } };
      download: { params: { urls: string[] }; response: void };
      choose_folder: { params: {}; response: string };
      folder: { params: {}; response: string };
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
