import type { Cookies } from "./session.ts";

const DOMAIN = "instagram.com";

export function on_instagram(domain: string): boolean {
  const host = domain.replace(/^\./, "").toLowerCase();
  return host === DOMAIN || host.endsWith(`.${DOMAIN}`);
}

function from_netscape(text: string): Cookies {
  const cookies: Cookies = {};
  for (const raw of text.split("\n")) {
    // curl marks HttpOnly cookies with this prefix on an otherwise normal line.
    const line = raw.replace(/^#HttpOnly_/, "").trim();
    if (!line || line.startsWith("#")) continue;
    const [domain, , , , , name, value] = line.split("\t");
    if (domain && on_instagram(domain) && name && value !== undefined) {
      cookies[name] = value;
    }
  }
  return cookies;
}

type JsonCookie = { name?: unknown; value?: unknown; domain?: unknown };

function from_json(parsed: unknown): Cookies {
  const cookies: Cookies = {};
  if (Array.isArray(parsed)) {
    for (const c of parsed as JsonCookie[]) {
      const on_domain = typeof c.domain !== "string" || on_instagram(c.domain);
      if (
        on_domain &&
        typeof c.name === "string" &&
        typeof c.value === "string"
      ) {
        cookies[c.name] = c.value;
      }
    }
  } else if (parsed && typeof parsed === "object") {
    for (const [name, value] of Object.entries(parsed)) {
      if (typeof value === "string") cookies[name] = value;
    }
  }
  return cookies;
}

// Reads a cookies.txt export, a browser extension's JSON array, or a plain
// {"name": "value"} object, keeping only Instagram's cookies.
export function parse_cookies(text: string): Cookies {
  const trimmed = text.trim();
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    try {
      return from_json(JSON.parse(trimmed));
    } catch {
      return {};
    }
  }
  return from_netscape(trimmed);
}

// Accepts the bare value or a pasted "sessionid=…" pair.
export function parse_sessionid(text: string): string {
  return text
    .trim()
    .replace(/^sessionid=/, "")
    .replace(/;$/, "")
    .trim();
}

// One paste box takes a cookie export or a bare sessionid. Returns no
// cookies when the text holds no session.
export function pasted_cookies(text: string): Cookies {
  const cookies = parse_cookies(text);
  if (cookies["sessionid"]) return cookies;
  const sessionid = parse_sessionid(text);
  return /^[^\s[{]+$/.test(sessionid) ? { sessionid } : {};
}
