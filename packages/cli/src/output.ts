import { styleText } from "node:util";
import yoctoSpinner from "yocto-spinner";

// Decoration goes to stderr so stdout carries only data a script can pipe.
const err = process.stderr;

const SPINNER_DELAY_MS = 300;

type Style = Parameters<typeof styleText>[0];

function paint(style: Style, text: string): string {
  return styleText(style, text, { stream: err });
}

export const color = {
  dim: (text: string) => paint("dim", text),
  bold: (text: string) => paint("bold", text),
  cyan: (text: string) => paint("cyan", text),
  green: (text: string) => paint("green", text),
  yellow: (text: string) => paint("yellow", text),
  red: (text: string) => paint("red", text),
};

let quiet = false;
let debug_on = Boolean(process.env["DOWNLOADER_DEBUG"]);

export function set_output(options: { json?: boolean; debug?: boolean }) {
  quiet = Boolean(options.json);
  if (options.debug) debug_on = true;
}

export function interactive(): boolean {
  return Boolean(
    process.stdin.isTTY && err.isTTY && !process.env["CI"] && !quiet,
  );
}

export function log(text: string) {
  if (!quiet) err.write(`${text}\n`);
}

export function success(text: string) {
  log(`${color.green("✔")} ${text}`);
}

export function warn(text: string) {
  log(`${color.yellow("!")} ${text}`);
}

export function error(text: string, hint?: string) {
  err.write(`${color.red("Error:")} ${text}\n`);
  if (hint) err.write(`${color.dim(hint)}\n`);
}

export function debugging(): boolean {
  return debug_on;
}

export function debug(text: string) {
  if (debug_on) err.write(`${color.dim(`[debug] ${text}`)}\n`);
}

export function data(text: string) {
  process.stdout.write(`${text}\n`);
}

export type Spinner = {
  text(text: string): void;
  stop(final?: string): void;
};

// The spinner appears only after a delay so fast steps print nothing. Off a
// TTY it prints the text once as a plain line.
export function spin(text: string): Spinner {
  if (quiet) return { text() {}, stop() {} };
  if (!err.isTTY) {
    log(text);
    return {
      text() {},
      stop(final) {
        if (final) log(final);
      },
    };
  }
  let current = text;
  let spinner: ReturnType<typeof yoctoSpinner> | undefined;
  const timer = setTimeout(() => {
    spinner = yoctoSpinner({ text: current, stream: err }).start();
  }, SPINNER_DELAY_MS);
  return {
    text(next) {
      current = next;
      if (spinner) spinner.text = next;
    },
    stop(final) {
      clearTimeout(timer);
      spinner?.stop();
      if (final) log(final);
    },
  };
}

export function json_ok(payload: unknown, meta: Record<string, unknown> = {}) {
  data(JSON.stringify({ ok: true, data: payload, meta }));
}

export function json_error(code: string, message: string, hint?: string) {
  data(
    JSON.stringify({
      ok: false,
      error: { code, message, ...(hint ? { hint } : {}) },
    }),
  );
}

export function format_bytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(1)} ${units[unit]}`;
}
