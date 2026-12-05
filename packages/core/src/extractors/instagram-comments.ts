import { BlockedError, ParseError } from "../errors.ts";
import type { Comment, CommentPage, ListCommentsOptions } from "../types.ts";
import { url_media_id } from "./instagram.ts";
import {
  has_session,
  session_get,
  session_headers,
} from "./instagram-session.ts";

const ORIGIN = "https://www.instagram.com";

type CommentNode = {
  pk?: string;
  text?: string;
  created_at?: number;
  comment_like_count?: number;
  child_comment_count?: number;
  user?: { username?: string };
};

type CommentsResponse = {
  comments?: CommentNode[];
  next_min_id?: string;
};

type RepliesResponse = {
  child_comments?: CommentNode[];
  has_more_head_child_comments?: boolean;
  next_min_child_cursor?: string;
};

function to_comments(nodes: CommentNode[], parent?: string): Comment[] {
  return nodes
    .filter((node) => node.pk)
    .map((node) => {
      const comment: Comment = {
        id: String(node.pk),
        author: node.user?.username ?? "",
        text: node.text ?? "",
        timestamp: node.created_at ?? 0,
        likes: node.comment_like_count ?? 0,
        replies: node.child_comment_count ?? 0,
      };
      if (parent) comment.parent = parent;
      return comment;
    });
}

// Anonymous requests to the comments API get the login page, so both
// listings need a session. Both page by min_id.
async function get_page<T>(
  url: string,
  path: string,
  options: ListCommentsOptions,
): Promise<T | null> {
  if (!has_session(options)) {
    throw new BlockedError("Comments need an Instagram session", 401);
  }
  const query = options.cursor
    ? `min_id=${encodeURIComponent(options.cursor)}`
    : "";
  const joined = query
    ? `${path}${path.includes("?") ? "&" : "?"}${query}`
    : path;
  const res = await session_get(`${ORIGIN}${joined}`, {
    ...options,
    headers: session_headers(options, url),
  });
  return (await res.json().catch(() => null)) as T | null;
}

// Lists a post's top-level comments, about 15 to a page, in the order the
// web app shows them. Each carries its reply count; listInstagramReplies
// reads the replies.
export async function listInstagramComments(
  url: string,
  options: ListCommentsOptions = {},
): Promise<CommentPage> {
  const media_id = url_media_id(url);
  const body = await get_page<CommentsResponse>(
    url,
    `/api/v1/media/${media_id}/comments/?can_support_threading=true&permalink_enabled=false`,
    options,
  );
  if (!body?.comments) {
    throw new ParseError("Unexpected comments response shape", "instagram");
  }
  const page: CommentPage = { comments: to_comments(body.comments) };
  if (body.next_min_id) page.cursor = body.next_min_id;
  return page;
}

// Lists the replies to one comment, oldest first, about 9 to a page.
export async function listInstagramReplies(
  url: string,
  comment_id: string,
  options: ListCommentsOptions = {},
): Promise<CommentPage> {
  if (!/^\d+$/.test(comment_id)) {
    throw new ParseError("Invalid comment ID", "instagram");
  }
  const media_id = url_media_id(url);
  const body = await get_page<RepliesResponse>(
    url,
    `/api/v1/media/${media_id}/comments/${comment_id}/child_comments/`,
    options,
  );
  if (!body?.child_comments) {
    throw new ParseError("Unexpected replies response shape", "instagram");
  }
  const page: CommentPage = {
    comments: to_comments(body.child_comments, comment_id),
  };
  if (body.has_more_head_child_comments && body.next_min_child_cursor) {
    page.cursor = body.next_min_child_cursor;
  }
  return page;
}
