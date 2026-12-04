import { debug } from "./output.ts";

// Logs every request the library and the downloader make. The query string is
// dropped: it holds signed tokens, and debug output gets pasted into issues.
let tracing = false;

export function trace_requests(): void {
  if (tracing) return;
  tracing = true;
  const original = globalThis.fetch;
  const traced = async (
    input: Parameters<typeof fetch>[0],
    init?: Parameters<typeof fetch>[1],
  ): Promise<Response> => {
    const request = input instanceof Request ? input : undefined;
    const url = new URL(request?.url ?? String(input));
    const method = init?.method ?? request?.method ?? "GET";
    const target = `${method} ${url.host}${url.pathname}`;
    const started = performance.now();
    try {
      const res = await original(input, init);
      const ms = Math.round(performance.now() - started);
      debug(`${target} -> ${res.status} (${ms} ms)`);
      return res;
    } catch (e) {
      debug(`${target} -> ${(e as Error).message}`);
      throw e;
    }
  };
  globalThis.fetch = Object.assign(traced, original);
}
