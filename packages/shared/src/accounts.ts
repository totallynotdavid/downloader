import {
  listFacebookPosts,
  listInstagramPosts,
  listInstagramSaved,
  type ListPostsOptions,
  type PostPage,
} from "@totallynotdavid/downloader";

export type Account = {
  platform: "instagram" | "facebook";
  handle: string;
  // How messages name the account: @natgeo, or facebook.com/natgeo.
  name: string;
  list: (handle: string, options: ListPostsOptions) => Promise<PostPage>;
  // Only the account's own session can list it, such as its saved posts.
  private?: true;
};

// Single path segments that name a site section, not an account.
const INSTAGRAM_SECTIONS = new Set([
  "accounts",
  "direct",
  "explore",
  "reels",
  "stories",
]);
const FACEBOOK_SECTIONS = new Set([
  "events",
  "gaming",
  "groups",
  "hashtag",
  "login",
  "marketplace",
  "media",
  "permalink.php",
  "photo",
  "photo.php",
  "reel",
  "share",
  "story.php",
  "video.php",
  "watch",
]);
// A profile tab such as facebook.com/natgeo/videos lists the same account.
const FACEBOOK_TABS = new Set(["photos", "posts", "reels", "videos"]);

function instagram(handle: string): Account {
  return {
    platform: "instagram",
    handle,
    name: `@${handle}`,
    list: listInstagramPosts,
  };
}

function instagram_saved(handle: string): Account {
  return {
    platform: "instagram",
    handle,
    name: `@${handle} saved posts`,
    list: listInstagramSaved,
    private: true,
  };
}

// instagram.com/<user>/saved/ and its all-posts tab. A named collection is
// not listed.
function is_saved(segments: string[]): boolean {
  const [, section, tab] = segments;
  if (section !== "saved") return false;
  return (
    segments.length === 2 || (segments.length === 3 && tab === "all-posts")
  );
}

function facebook(handle: string, path: string): Account {
  return {
    platform: "facebook",
    handle,
    name: `facebook.com/${path}`,
    list: listFacebookPosts,
  };
}

function parse_url(target: string): URL | undefined {
  try {
    return new URL(/^https?:\/\//i.test(target) ? target : `https://${target}`);
  } catch {
    return undefined;
  }
}

// Reads an account from @user or a profile URL. A post, video or photo URL
// is not an account.
export function account(target: string): Account | undefined {
  if (target.startsWith("@")) return instagram(target.slice(1));
  const url = parse_url(target);
  if (!url) return undefined;
  const host = url.hostname.replace(/^(www|m|web)\./, "");
  const segments = url.pathname.split("/").filter(Boolean);
  const [first, second] = segments;
  if (!first) return undefined;

  if (host === "instagram.com") {
    if (INSTAGRAM_SECTIONS.has(first)) return undefined;
    if (segments.length === 1) return instagram(first);
    return is_saved(segments) ? instagram_saved(first) : undefined;
  }
  if (host !== "facebook.com" && host !== "fb.com") return undefined;
  if (first === "profile.php") {
    const id = url.searchParams.get("id");
    return id ? facebook(id, `profile.php?id=${id}`) : undefined;
  }
  // facebook.com/people/<name>/<id> is a profile without a username.
  if (first === "people") {
    const id = segments[2];
    return id && segments.length === 3
      ? facebook(id, segments.join("/"))
      : undefined;
  }
  const tab = segments.length === 2 && FACEBOOK_TABS.has(second ?? "");
  if ((segments.length === 1 || tab) && !FACEBOOK_SECTIONS.has(first)) {
    return facebook(first, first);
  }
  return undefined;
}
