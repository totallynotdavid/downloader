export { resolve } from "./resolve.ts";
export { listFacebookPosts } from "./extractors/facebook-posts.ts";
export { listInstagramPosts } from "./extractors/instagram-posts.ts";
export {
  listInstagramSaved,
  type SavedOptions,
} from "./extractors/instagram-saved.ts";
export { getInstagramViewer } from "./extractors/instagram-session.ts";
export {
  listInstagramComments,
  listInstagramReplies,
} from "./extractors/instagram-comments.ts";

export type {
  Comment,
  CommentPage,
  ListCommentsOptions,
  InstagramViewer,
  MediaResult,
  MediaItem,
  ResolveOptions,
  ListPostsOptions,
  Post,
  PostPage,
} from "./types.ts";

export {
  PlatformNotSupportedError,
  NetworkError,
  BlockedError,
  ParseError,
} from "./errors.ts";
