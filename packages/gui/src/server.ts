import { randomBytes, timingSafeEqual } from "node:crypto";
import { once } from "node:events";
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";
import page from "../dist/page.txt" with { type: "text" };
import style from "../dist/style.txt" with { type: "text" };
import script from "../dist/view.txt" with { type: "text" };
import type { Emit, Handlers } from "./api.ts";

const MAX_BODY = 1 << 20;

// The page loads only its own script and style; thumbnails come from the
// sites' CDNs over https.
const CSP =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src https:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

const ASSETS: Record<string, { type: string; body: string }> = {
  "/": { type: "text/html; charset=utf-8", body: page },
  "/view.js": { type: "text/javascript; charset=utf-8", body: script },
  "/style.css": { type: "text/css; charset=utf-8", body: style },
};

export type Gui = {
  // Holds the token after #, which the page sends back with every request.
  url: string;
  // Settles once no page has been connected for idle_ms.
  closed: Promise<void>;
  close: () => void;
};

export type ServeOptions = {
  app: (emit: Emit) => Handlers;
  // How long the server waits after the last page disconnects.
  idle_ms: number;
  // How long it waits for the first page to connect.
  first_ms: number;
};

// Serves the page and its requests on 127.0.0.1. Another local program or a
// web page can reach the port, so every request must name the port in Host,
// which defeats DNS rebinding, and carry the launch's random token.
export async function serve(options: ServeOptions): Promise<Gui> {
  const token = randomBytes(32).toString("base64url");
  const pages = new Pages(options);
  const handlers = options.app(pages.emit);
  let host = "";

  const server = createServer((req, res) => {
    if (req.headers.host !== host) return reply(res, 421, "Wrong host");
    const url = new URL(req.url ?? "/", `http://${host}`);
    if (req.method === "GET" && url.pathname === "/events") {
      if (!same(url.searchParams.get("token"), token)) {
        return reply(res, 403, "Bad token");
      }
      return pages.add(res);
    }
    if (req.method === "POST" && url.pathname.startsWith("/rpc/")) {
      if (!same(req.headers["x-token"], token)) {
        return reply(res, 403, "Bad token");
      }
      return void call(handlers, url.pathname.slice(5), req, res);
    }
    const asset = ASSETS[url.pathname];
    if (req.method !== "GET" || !asset) return reply(res, 404, "Not found");
    res.writeHead(200, {
      "content-type": asset.type,
      "content-security-policy": CSP,
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
      "x-content-type-options": "nosniff",
    });
    res.end(asset.body);
  });

  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  host = `127.0.0.1:${(server.address() as AddressInfo).port}`;

  return {
    url: `http://${host}/#${token}`,
    closed: close_when(pages.idle(), server),
    close: () => pages.stop(),
  };
}

async function close_when(idle: Promise<void>, server: Server) {
  await idle;
  const stopped = once(server, "close");
  server.close();
  server.closeAllConnections();
  await stopped;
}

async function call(
  handlers: Handlers,
  name: string,
  req: IncomingMessage,
  res: ServerResponse,
) {
  if (!Object.hasOwn(handlers, name)) return reply(res, 404, "No such call");
  try {
    const params = JSON.parse((await body(req)) || "{}");
    const handler = handlers[name as keyof Handlers] as (
      params: unknown,
    ) => Promise<unknown>;
    send_json(res, 200, { ok: true, data: await handler(params) });
  } catch (e) {
    send_json(res, 200, {
      ok: false,
      error: e instanceof Error ? e.message : String(e),
    });
  }
}

function body(req: IncomingMessage): Promise<string> {
  return new Promise((done, fail) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        fail(new Error("Request too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => done(Buffer.concat(chunks).toString("utf8")));
    req.on("error", fail);
  });
}

function same(given: string | string[] | null | undefined, token: string) {
  if (typeof given !== "string") return false;
  const a = Buffer.from(given);
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

function reply(res: ServerResponse, status: number, text: string) {
  res.writeHead(status, { "content-type": "text/plain; charset=utf-8" });
  res.end(text);
}

function send_json(res: ServerResponse, status: number, value: unknown) {
  res.writeHead(status, {
    "content-type": "application/json",
    "cache-control": "no-store",
  });
  res.end(JSON.stringify(value));
}

// The connected pages' event streams. The app is open while one is connected;
// a reload reconnects within the idle window.
class Pages {
  #streams = new Set<ServerResponse>();
  #timer: ReturnType<typeof setTimeout> | undefined;
  #on_idle: () => void = () => {};
  #idle: Promise<void>;
  #idle_ms: number;

  constructor(options: { idle_ms: number; first_ms: number }) {
    this.#idle_ms = options.idle_ms;
    this.#idle = new Promise((done) => {
      this.#on_idle = done;
    });
    this.#arm(options.first_ms);
  }

  idle(): Promise<void> {
    return this.#idle;
  }

  add(res: ServerResponse) {
    clearTimeout(this.#timer);
    res.writeHead(200, {
      "content-type": "text/event-stream",
      "cache-control": "no-store",
    });
    res.write(": open\n\n");
    this.#streams.add(res);
    res.on("close", () => {
      this.#streams.delete(res);
      if (!this.#streams.size) this.#arm(this.#idle_ms);
    });
  }

  emit: Emit = (name, data) => {
    const frame = `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of this.#streams) res.write(frame);
  };

  stop() {
    clearTimeout(this.#timer);
    for (const res of this.#streams) res.end();
    this.#on_idle();
  }

  #arm(ms: number) {
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => this.#on_idle(), ms);
  }
}
