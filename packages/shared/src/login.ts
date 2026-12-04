import { read_auth, write_auth } from "./config.ts";
import type { Cookies } from "./session.ts";

export async function save_session(
  cookies: Cookies,
  username: string,
): Promise<void> {
  const auth = await read_auth();
  auth.instagram = { cookies, username, saved_at: new Date().toISOString() };
  await write_auth(auth);
}

// Returns whether a session was saved.
export async function forget_session(): Promise<boolean> {
  const auth = await read_auth();
  const had = Boolean(auth.instagram);
  delete auth.instagram;
  await write_auth(auth);
  return had;
}

// The account the saved session was checked against when it was saved.
// Reads the file only; whether Instagram still accepts it needs a request.
export async function saved_username(): Promise<string | undefined> {
  const session = (await read_auth()).instagram;
  if (!session) return undefined;
  return session.username ?? "";
}
