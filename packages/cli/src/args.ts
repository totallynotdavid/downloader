import { parseArgs } from "node:util";
import { color } from "./output.ts";

export type Flag = {
  name: string;
  short?: string;
  type: "boolean" | "string";
  arg?: string;
  description: string;
};

export type CommandSpec = {
  name: string;
  usage: string;
  description: string;
  flags: Flag[];
  examples?: string[];
};

export const GLOBAL_FLAGS: Flag[] = [
  { name: "json", type: "boolean", description: "Print one JSON result" },
  { name: "debug", type: "boolean", description: "Print debug output" },
  { name: "help", short: "h", type: "boolean", description: "Show help" },
  { name: "version", short: "v", type: "boolean", description: "Show version" },
];

export class UsageError extends Error {
  readonly hint: string | undefined;

  constructor(message: string, hint?: string) {
    super(message);
    this.name = "UsageError";
    this.hint = hint;
  }
}

export type Parsed = {
  flags: Record<string, string | boolean | undefined>;
  positionals: string[];
};

export function parse(spec: CommandSpec, argv: string[]): Parsed {
  const flags = [...spec.flags, ...GLOBAL_FLAGS];
  const options: Record<
    string,
    { type: "boolean" | "string"; short?: string }
  > = {};
  for (const flag of flags) {
    options[flag.name] = flag.short
      ? { type: flag.type, short: flag.short }
      : { type: flag.type };
  }
  try {
    const { values, positionals } = parseArgs({
      args: argv,
      options,
      allowPositionals: true,
      strict: true,
    });
    return { flags: values, positionals };
  } catch (e) {
    throw to_usage_error(e, flags);
  }
}

function to_usage_error(e: unknown, flags: Flag[]): UsageError {
  const message = e instanceof Error ? e.message : String(e);
  const unknown = message.match(/Unknown option '(-{1,2}[^']+)'/)?.[1];
  if (!unknown) return new UsageError(message.split(".")[0] ?? message);
  const guess = closest(
    unknown.replace(/^-+/, ""),
    flags.map((f) => f.name),
  );
  return new UsageError(
    `Unknown option ${unknown}`,
    guess ? `Did you mean --${guess}?` : undefined,
  );
}

export function closest(input: string, names: string[]): string | undefined {
  let best: string | undefined;
  let best_distance = Number.POSITIVE_INFINITY;
  for (const name of names) {
    const distance = levenshtein(input, name);
    if (distance < best_distance) {
      best = name;
      best_distance = distance;
    }
  }
  return best_distance <= Math.max(2, Math.floor(input.length / 3))
    ? best
    : undefined;
}

function levenshtein(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(
        (previous[j] ?? 0) + 1,
        (current[j - 1] ?? 0) + 1,
        (previous[j - 1] ?? 0) + cost,
      );
    }
    previous = current;
  }
  return previous[b.length] ?? 0;
}

function flag_label(flag: Flag): string {
  const short = flag.short ? `-${flag.short}, ` : "    ";
  const arg = flag.type === "string" ? ` <${flag.arg ?? "value"}>` : "";
  return `${short}--${flag.name}${arg}`;
}

function flag_rows(flags: Flag[]): string[] {
  const labels = flags.map(flag_label);
  const width = Math.max(...labels.map((l) => l.length)) + 2;
  return flags.map(
    (flag, i) => `  ${(labels[i] ?? "").padEnd(width)}${flag.description}`,
  );
}

export function help(spec: CommandSpec, commands?: CommandSpec[]): string {
  const lines = [
    "",
    `  ${color.bold("downloader")} ${spec.usage}`,
    "",
    `  ${spec.description}`,
    "",
  ];
  if (commands) {
    lines.push(`  ${color.dim("Commands:")}`, "");
    const width = Math.max(...commands.map((c) => c.usage.length)) + 2;
    for (const command of commands) {
      lines.push(`    ${command.usage.padEnd(width)}${command.description}`);
    }
    lines.push("");
  }
  if (spec.flags.length) {
    lines.push(`  ${color.dim("Options:")}`, "");
    lines.push(...flag_rows(spec.flags).map((row) => `  ${row}`), "");
  }
  lines.push(`  ${color.dim("Global options:")}`, "");
  lines.push(...flag_rows(GLOBAL_FLAGS).map((row) => `  ${row}`), "");
  if (spec.examples?.length) {
    lines.push(`  ${color.dim("Examples:")}`, "");
    for (const example of spec.examples) {
      lines.push(`  ${color.dim("$")} ${example}`);
    }
    lines.push("");
  }
  return lines.join("\n");
}
