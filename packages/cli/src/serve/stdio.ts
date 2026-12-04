import { createInterface } from "node:readline";
import type { Readable, Writable } from "node:stream";
import { describe } from "../errors.ts";
import { type Emit, type Handlers, PROTOCOL } from "./protocol.ts";

// Answers JSON lines. Each input line is {id, method, params}; each reply is
// {id, ok: true, data} or {id, ok: false, error: {code, message}}. The
// codes are the CLI's --json codes; their hints name CLI commands, so the
// app writes its own.
// Events arrive as {event, data} between replies, and the first line out is
// the ready event. Calls run concurrently and replies come in the order they
// finish. Settles when the input ends and every call has answered.
export async function serve_stdio(
  app: (emit: Emit) => Handlers,
  input: Readable,
  output: Writable,
): Promise<void> {
  const send = (value: unknown): void => {
    output.write(`${JSON.stringify(value)}\n`);
  };
  const emit: Emit = (event, data) => send({ event, data });
  const handlers = app(emit);
  emit("ready", { protocol: PROTOCOL });

  const pending = new Set<Promise<void>>();
  for await (const line of createInterface({ input, crlfDelay: Infinity })) {
    if (!line.trim()) continue;
    const call = answer(handlers, line).then(send);
    pending.add(call);
    void call.finally(() => pending.delete(call));
  }
  await Promise.all(pending);
}

async function answer(handlers: Handlers, line: string): Promise<unknown> {
  let request;
  try {
    request = JSON.parse(line);
  } catch {
    return {
      id: null,
      ok: false,
      error: { code: "bad_request", message: "A request is one JSON object" },
    };
  }
  const id: unknown = request?.id ?? null;
  try {
    const method = request.method;
    if (typeof method !== "string" || !Object.hasOwn(handlers, method)) {
      return {
        id,
        ok: false,
        error: { code: "no_method", message: `No such method: ${method}` },
      };
    }
    const handler = handlers[method as keyof Handlers] as (
      params: unknown,
      id: unknown,
    ) => Promise<unknown>;
    return { id, ok: true, data: await handler(request.params ?? {}, id) };
  } catch (e) {
    const { code, message } = describe(e);
    return { id, ok: false, error: { code, message } };
  }
}
