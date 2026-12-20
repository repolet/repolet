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

export function createConsoleLogger(level: "debug" | "info" | "warn" | "error" = "info", bindings: LogFields = {}): Logger {
  const levels = ["debug", "info", "warn", "error"] as const;
  const threshold = levels.indexOf(level);
  const write = (method: (value: string) => void, name: string, message: string, fields: LogFields = {}): void => {
    if (levels.indexOf(name as typeof levels[number]) < threshold) return;
    method(JSON.stringify({ time: new Date().toISOString(), level: name, message, ...bindings, ...fields }));
  };
  return {
    debug: (message, fields) => write(console.debug, "debug", message, fields),
    info: (message, fields) => write(console.info, "info", message, fields),
    warn: (message, fields) => write(console.warn, "warn", message, fields),
    error: (message, fields) => write(console.error, "error", message, fields),
    child: (fields) => createConsoleLogger(level, { ...bindings, ...fields })
  };
}
