import { BlockedError } from "@totallynotdavid/downloader";
import { read_auth } from "./config.ts";
import { debug } from "./log.ts";

export type Cookies = Record<string, string>;

export class SessionRefusedError extends Error {
  constructor() {
    super("Instagram refused the saved session too");
    this.name = "SessionRefusedError";
  }
}

export class NoSessionError extends Error {
  constructor() {
    super("No Instagram session is saved");
    this.name = "NoSessionError";
  }
}

export async function saved_cookies(): Promise<Cookies | undefined> {
  return (await read_auth()).instagram?.cookies;
}

export async function required_cookies(): Promise<Cookies> {
  const cookies = await saved_cookies();
  if (!cookies) throw new NoSessionError();
  return cookies;
}

// A block on a request that already carried the saved session means the
// session is the problem, so logging in again is the fix and the anonymous
// block hint would mislead.
export function session_refused(e: unknown): never {
  if (!(e instanceof BlockedError)) throw e;
  throw new SessionRefusedError();
}

// Anonymous first: a request made with the account can get the account
// flagged. The saved session is used only when Instagram refuses anonymous
// access, and the caller learns which cookies worked so later calls reuse them.
export async function with_session<T>(
  run: (cookies: Cookies | undefined) => Promise<T>,
  cookies?: Cookies,
): Promise<{ value: T; cookies: Cookies | undefined }> {
  try {
    return { value: await run(cookies), cookies };
  } catch (e) {
    if (cookies || !(e instanceof BlockedError)) throw e;
    const saved = await saved_cookies();
    if (!saved) throw e;
    debug("anonymous request was refused; retrying with the saved session");
    return {
      value: await run(saved).catch(session_refused),
      cookies: saved,
    };
  }
}
