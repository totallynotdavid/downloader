import {
  BlockedError,
  NetworkError,
  ParseError,
  PlatformNotSupportedError,
} from "@totallynotdavid/downloader";
import {
  NoSessionError,
  SessionRefusedError,
} from "@totallynotdavid/downloader-shared";
import { UsageError } from "./args.ts";

export const ISSUES_URL =
  "https://github.com/totallynotdavid/downloader/issues";

export type Failure = {
  code: string;
  message: string;
  hint?: string;
  exit: number;
};

export class CliError extends Error {
  readonly code: string;
  readonly hint: string | undefined;

  constructor(code: string, message: string, hint?: string) {
    super(message);
    this.name = "CliError";
    this.code = code;
    this.hint = hint;
  }
}

function failure(
  code: string,
  message: string,
  exit: number,
  hint?: string,
): Failure {
  return hint ? { code, message, exit, hint } : { code, message, exit };
}

export function describe(e: unknown): Failure {
  if (e instanceof Error && e.name === "ExitPromptError") {
    return failure("cancelled", "Cancelled", 130);
  }
  if (e instanceof UsageError) {
    return failure(
      "usage",
      e.message,
      2,
      e.hint ?? "Run downloader --help for usage.",
    );
  }
  if (e instanceof CliError) return failure(e.code, e.message, 1, e.hint);
  if (e instanceof NoSessionError) {
    return failure("not_logged_in", e.message, 1, "Run downloader login.");
  }
  if (e instanceof SessionRefusedError) {
    return failure(
      "session_refused",
      e.message,
      1,
      "Run downloader whoami to check it, then downloader login to replace it.",
    );
  }
  if (e instanceof PlatformNotSupportedError) {
    return failure(
      "unsupported",
      e.message,
      2,
      "Supported: Instagram, TikTok, YouTube, X, Reddit, Facebook, Pinterest, Imgur.",
    );
  }
  if (e instanceof BlockedError) {
    return failure(
      "blocked",
      e.message,
      1,
      "Instagram refused anonymous access from this network. Run downloader login, or retry from another network.",
    );
  }
  if (e instanceof NetworkError) {
    if (e.statusCode === 404) return failure("not_found", e.message, 1);
    if (e.statusCode === 429) {
      return failure(
        "rate_limited",
        e.message,
        1,
        "The site is rate limiting this network. Wait a few minutes and retry.",
      );
    }
    // The message says what to do: only the extractor knows how its site
    // signs a user in.
    if (e.statusCode === 401) return failure("login_required", e.message, 1);
    if (e.statusCode === 403) {
      return failure(
        "refused",
        e.message,
        1,
        "The site refused the request from this network. Retry later or from another network.",
      );
    }
    return failure("network", e.message, 1);
  }
  if (e instanceof ParseError) {
    return failure(
      "parse",
      e.message,
      1,
      `The site may have changed. Rerun with --debug and report it at ${ISSUES_URL}`,
    );
  }
  const message = e instanceof Error ? e.message : String(e);
  return failure("internal", message, 1, `Report it at ${ISSUES_URL}`);
}
