export class RepoletError extends Error {
  public readonly code: string;
  constructor(message: string, code: string, options: { cause?: unknown } = {}) {
    super(message, options);
    this.name = new.target.name;
    this.code = code;
  }
}

export class ConfigurationError extends RepoletError {
  constructor(message: string, options: { cause?: unknown } = {}) {
    super(message, "CONFIGURATION_ERROR", options);
  }
}

export class PluginError extends RepoletError {
  constructor(message: string, options: { cause?: unknown } = {}) {
    super(message, "PLUGIN_ERROR", options);
  }
}

export class RuntimeError extends RepoletError {
  constructor(message: string, options: { cause?: unknown } = {}) {
    super(message, "RUNTIME_ERROR", options);
  }
}
