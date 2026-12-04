import { NetworkError } from "./errors.ts";

const DEFAULT_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Safari/537.36";
const DEFAULT_TIMEOUT = 10_000;

type FetchOptions = {
  headers?: Record<string, string>;
  timeout?: number;
  // "manual" turns a redirect into a thrown NetworkError instead of following it.
  redirect?: "manual";
};

type SendInit = {
  method?: string;
  headers: Record<string, string>;
  body?: string;
  redirect?: "manual";
};

function merge_headers(headers: Record<string, string>): Headers {
  const merged = new Headers();
  for (const [name, value] of Object.entries(headers)) {
    merged.set(name, value);
  }
  return merged;
}

// Errors name the host only: request URLs carry signed tokens and session
// parameters that do not belong in a message a user pastes into an issue.
function host(url: string): string {
  return new URL(url).host;
}

async function send(
  url: string,
  init: SendInit,
  timeout_ms: number | undefined,
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    timeout_ms ?? DEFAULT_TIMEOUT,
  );

  try {
    const res = await fetch(url, {
      ...init,
      headers: merge_headers(init.headers),
      signal: controller.signal,
    });

    if (!res.ok) {
      await res.body?.cancel();
      throw new NetworkError(
        `HTTP ${res.status} from ${host(url)}`,
        res.status,
      );
    }

    const body = await res.arrayBuffer();
    const copy = new Response(body.byteLength > 0 ? body : null, {
      status: res.status,
      statusText: res.statusText,
      headers: res.headers,
    });
    // A built Response has an empty url; callers read where a redirect landed.
    Object.defineProperty(copy, "url", { value: res.url });
    return copy;
  } catch (e: unknown) {
    if (e instanceof Error && e.name === "AbortError") {
      throw new NetworkError(`${host(url)} did not answer in time`, 408);
    }
    if (e instanceof NetworkError) throw e;
    const message = e instanceof Error ? e.message : "Unknown error";
    throw new NetworkError(`${host(url)}: ${message}`);
  } finally {
    clearTimeout(timeout);
  }
}

export function http_get(
  url: string,
  options: FetchOptions = {},
): Promise<Response> {
  return send(
    url,
    {
      headers: {
        "User-Agent": DEFAULT_USER_AGENT,
        "Accept-Language": "en-US,en;q=0.9",
        ...options.headers,
      },
      ...(options.redirect ? { redirect: options.redirect } : {}),
    },
    options.timeout,
  );
}

export function http_post(
  url: string,
  body: string | URLSearchParams,
  options: FetchOptions = {},
): Promise<Response> {
  return send(
    url,
    {
      method: "POST",
      headers: {
        "User-Agent": DEFAULT_USER_AGENT,
        "Content-Type":
          body instanceof URLSearchParams
            ? "application/x-www-form-urlencoded"
            : "application/json",
        ...options.headers,
      },
      body: body.toString(),
      ...(options.redirect ? { redirect: options.redirect } : {}),
    },
    options.timeout,
  );
}
