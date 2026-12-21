export type LogFields = Record<string, unknown>;

export interface Logger {
  debug(message: string, fields?: LogFields): void;
  info(message: string, fields?: LogFields): void;
  warn(message: string, fields?: LogFields): void;
  error(message: string, fields?: LogFields): void;
  child(fields: LogFields): Logger;
}

const noop = (): void => undefined;

export const noopLogger: Logger = {
  debug: noop,
  info: noop,
  warn: noop,
  error: noop,
  child: () => noopLogger
};

const SECRET_KEY = /(token|secret|password|private.?key|authorization|cookie|credential)/i;
const SECRET_VALUE_PATTERNS = [
  /\bgh[pousr]_[A-Za-z0-9_]{20,}\b/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g,
  /\bBearer\s+[A-Za-z0-9._~+\/-]+=*/gi,
  /\b(?:token|secret|password|api[_-]?key)\s*[:=]\s*["']?[^,\s"']+/gi,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g
];

function redactString(value: string): string {
  let output = value.length > 4_000 ? `${value.slice(0, 4_000)}…[truncated]` : value;
  for (const pattern of SECRET_VALUE_PATTERNS) output = output.replace(pattern, "[REDACTED]");
  return output;
}

function sanitize(value: unknown, seen: WeakSet<object>, depth: number, key?: string): unknown {
  if (key && SECRET_KEY.test(key)) return "[REDACTED]";
  if (typeof value === "string") return redactString(value);
  if (typeof value === "bigint") return value.toString();
  if (
    typeof value === "number" ||
    typeof value === "boolean" ||
    value === null ||
    value === undefined
  )
    return value;
  if (value instanceof Error) return { name: value.name, message: redactString(value.message) };
  if (value instanceof Date) return value.toISOString();
  if (depth >= 5) return "[MaxDepth]";
  if (typeof value === "object") {
    if (seen.has(value)) return "[Circular]";
    seen.add(value);
    if (Array.isArray(value))
      return value.slice(0, 50).map((item) => sanitize(item, seen, depth + 1));
    const result = Object.create(null) as Record<string, unknown>;
    for (const [childKey, childValue] of Object.entries(value).slice(0, 100)) {
      result[childKey] = sanitize(childValue, seen, depth + 1, childKey);
    }
    return result;
  }
  return String(value);
}

export function createConsoleLogger(
  level: "debug" | "info" | "warn" | "error" = "info",
  bindings: LogFields = {}
): Logger {
  const levels = ["debug", "info", "warn", "error"] as const;
  const threshold = levels.indexOf(level);
  const write = (
    method: (value: string) => void,
    name: (typeof levels)[number],
    message: string,
    fields: LogFields = {}
  ): void => {
    if (levels.indexOf(name) < threshold) return;
    try {
      const seen = new WeakSet<object>();
      const record = sanitize(
        { ...bindings, ...fields, time: new Date().toISOString(), level: name, message },
        seen,
        0
      );
      method(JSON.stringify(record));
    } catch {
      method(
        JSON.stringify({
          time: new Date().toISOString(),
          level: name,
          message: "Logger serialization failed"
        })
      );
    }
  };
  return {
    debug: (message, fields) => write(console.debug, "debug", message, fields),
    info: (message, fields) => write(console.info, "info", message, fields),
    warn: (message, fields) => write(console.warn, "warn", message, fields),
    error: (message, fields) => write(console.error, "error", message, fields),
    child: (fields) => createConsoleLogger(level, { ...bindings, ...fields })
  };
}
