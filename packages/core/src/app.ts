import type { EventEnvelope, EventName, PayloadFor } from "./events.js";
import type { Logger } from "./logger.js";
import { noopLogger } from "./logger.js";
import { PluginError, RuntimeError } from "./errors.js";

export interface EventContext<E extends EventName = EventName, TClient = unknown> {
  readonly id: string;
  readonly eventName: E;
  readonly action?: string;
  readonly payload: PayloadFor<E>;
  readonly installationId?: number;
  readonly repositoryId?: number;
  /** Undefined for events without a GitHub App installation context (for example, `ping`). */
  readonly octokit: TClient | undefined;
  readonly config: unknown;
  readonly log: Logger;
}

export type EventHandler<E extends EventName = EventName, TClient = unknown> = (
  context: EventContext<E, TClient>
) => void | Promise<void>;
export type Middleware<TClient = unknown> = (
  context: EventContext<EventName, TClient>,
  next: () => Promise<void>
) => void | Promise<void>;

export type PermissionLevel = "read" | "write";
export type PermissionSet = Readonly<Record<string, PermissionLevel>>;

export interface PluginManifest {
  name: string;
  version?: string;
  events: readonly EventName[];
  permissions?: PermissionSet;
}

export interface PluginDefinition<TClient = unknown> {
  manifest: PluginManifest;
  setup(app: Application<TClient>): void | Promise<void>;
}

export interface ApplicationOptions<TClient = unknown> {
  octokitFactory?: (installationId: number) => TClient | Promise<TClient>;
  config?: unknown;
  logger?: Logger;
  requiredPermissions?: PermissionSet;
}

interface MiddlewareRegistration<TClient> {
  middleware: Middleware<TClient>;
  events?: ReadonlySet<string>;
}

const EVENT_NAME_PATTERN = /^[a-z][a-z0-9_]*(?:\.[a-z0-9_]+)?$/;
const PERMISSION_NAME_PATTERN = /^[a-z][a-z0-9_]*$/;

function validatePermissionSet(name: string, permissions: PermissionSet): void {
  for (const [permission, level] of Object.entries(permissions)) {
    if (!PERMISSION_NAME_PATTERN.test(permission) || (level !== "read" && level !== "write")) {
      throw new PluginError(
        `"${name}" declares an invalid permission requirement for "${permission}"`
      );
    }
  }
}

export class Application<TClient = unknown> {
  private readonly handlers = new Map<string, Array<EventHandler<EventName, TClient>>>();
  private readonly middlewares: MiddlewareRegistration<TClient>[] = [];
  private readonly pluginNames = new Set<string>();
  private readonly pluginManifests = new Map<string, PluginManifest>();
  private readonly explicitPermissions: Record<string, PermissionLevel> = {};
  private registrationScope: { name: string; events: Set<string> } | undefined;
  private readonly octokitFactory: ApplicationOptions<TClient>["octokitFactory"];
  private readonly config: unknown;
  private readonly logger: Logger;

  constructor(options: ApplicationOptions<TClient> = {}) {
    this.octokitFactory = options.octokitFactory;
    this.config = options.config ?? {};
    this.logger = options.logger ?? noopLogger;
    if (options.requiredPermissions) {
      validatePermissionSet("application", options.requiredPermissions);
      Object.assign(this.explicitPermissions, options.requiredPermissions);
    }
  }

  on<E extends EventName>(event: E, handler: EventHandler<E, TClient>): this {
    this.validateRegistrationEvent(event);
    const existing = this.handlers.get(event) ?? [];
    existing.push(handler as EventHandler<EventName, TClient>);
    this.handlers.set(event, existing);
    return this;
  }

  /** Registers application-wide middleware, or plugin-scoped middleware during plugin setup. */
  use(middleware: Middleware<TClient>): this {
    this.middlewares.push({
      middleware,
      ...(this.registrationScope ? { events: new Set(this.registrationScope.events) } : {})
    });
    return this;
  }

  /** Adds GitHub App permissions needed by handlers registered directly on the application. */
  requirePermissions(permissions: PermissionSet): this {
    validatePermissionSet("application", permissions);
    for (const [permission, level] of Object.entries(permissions)) {
      if (level === "write" || this.explicitPermissions[permission] === undefined) {
        this.explicitPermissions[permission] = level;
      }
    }
    return this;
  }

  async register(plugin: PluginDefinition<TClient>): Promise<this> {
    const manifest = plugin?.manifest;
    const name = manifest?.name;
    const events = manifest?.events;
    if (typeof name !== "string" || !/^[a-z0-9][a-z0-9._-]*$/i.test(name)) {
      throw new PluginError(`Invalid plugin name: ${typeof name === "string" ? name : "<empty>"}`);
    }
    if (this.pluginNames.has(name)) throw new PluginError(`Plugin already registered: ${name}`);
    if (
      !Array.isArray(events) ||
      events.length === 0 ||
      events.some((event) => typeof event !== "string" || !EVENT_NAME_PATTERN.test(event))
    ) {
      throw new PluginError(`Plugin "${name}" must declare at least one valid event`);
    }
    if (new Set(events).size !== events.length)
      throw new PluginError(`Plugin "${name}" declares duplicate events`);
    validatePermissionSet(`plugin "${name}"`, manifest.permissions ?? {});
    if (typeof plugin.setup !== "function")
      throw new PluginError(`Plugin "${name}" must provide a setup function`);
    if (this.registrationScope)
      throw new PluginError("Nested or concurrent plugin registration is not supported");

    const previousHandlers = new Map(
      [...this.handlers].map(([event, registered]) => [event, [...registered]])
    );
    const previousMiddlewareCount = this.middlewares.length;
    const previousPermissions = { ...this.explicitPermissions };
    this.pluginNames.add(name);
    this.registrationScope = { name, events: new Set(events) };
    try {
      await plugin.setup(this);
      this.pluginManifests.set(
        name,
        Object.freeze({
          ...manifest,
          events: Object.freeze([...events]),
          ...(manifest.permissions
            ? { permissions: Object.freeze({ ...manifest.permissions }) }
            : {})
        })
      );
      this.logger.info("Plugin registered", { plugin: name, events });
      return this;
    } catch (error) {
      this.pluginNames.delete(name);
      this.pluginManifests.delete(name);
      this.handlers.clear();
      for (const [event, registered] of previousHandlers) this.handlers.set(event, registered);
      this.middlewares.splice(previousMiddlewareCount);
      for (const key of Object.keys(this.explicitPermissions)) delete this.explicitPermissions[key];
      Object.assign(this.explicitPermissions, previousPermissions);
      throw error instanceof PluginError
        ? error
        : new PluginError(`Plugin "${name}" failed during setup`, { cause: error });
    } finally {
      this.registrationScope = undefined;
    }
  }

  async receive<P>(envelope: EventEnvelope<P>): Promise<void> {
    if (
      !envelope ||
      typeof envelope.id !== "string" ||
      envelope.id.length === 0 ||
      envelope.id.length > 200
    ) {
      throw new RuntimeError("Invalid event envelope delivery ID");
    }
    if (typeof envelope.eventName !== "string" || !EVENT_NAME_PATTERN.test(envelope.eventName)) {
      throw new RuntimeError("Invalid event envelope event name");
    }
    if (
      typeof envelope.receivedAt !== "string" ||
      !Number.isFinite(Date.parse(envelope.receivedAt))
    ) {
      throw new RuntimeError("Invalid event envelope receivedAt timestamp");
    }
    if (
      envelope.installationId !== undefined &&
      (!Number.isSafeInteger(envelope.installationId) || envelope.installationId <= 0)
    ) {
      throw new RuntimeError("Invalid event envelope installationId");
    }
    if (
      envelope.repositoryId !== undefined &&
      (!Number.isSafeInteger(envelope.repositoryId) || envelope.repositoryId <= 0)
    ) {
      throw new RuntimeError("Invalid event envelope repositoryId");
    }

    const handlers = this.handlers.get(envelope.eventName) ?? [];
    if (handlers.length === 0) {
      this.logger.debug("No handlers registered for event", {
        event: envelope.eventName,
        deliveryId: envelope.id
      });
      return;
    }

    let octokit: TClient | undefined;
    if (envelope.installationId !== undefined && this.octokitFactory) {
      octokit = await this.octokitFactory(envelope.installationId);
    }

    const context: EventContext<EventName, TClient> = {
      id: envelope.id,
      eventName: envelope.eventName,
      ...(envelope.action ? { action: envelope.action } : {}),
      payload: envelope.payload as PayloadFor<EventName>,
      ...(envelope.installationId !== undefined ? { installationId: envelope.installationId } : {}),
      ...(envelope.repositoryId !== undefined ? { repositoryId: envelope.repositoryId } : {}),
      octokit,
      config: this.config,
      log: this.logger.child({ deliveryId: envelope.id, event: envelope.eventName })
    };

    const applicable = this.middlewares.filter(
      (entry) => !entry.events || entry.events.has(envelope.eventName)
    );
    let nextIndex = -1;
    const dispatch = async (): Promise<void> => {
      nextIndex += 1;
      const registration = applicable[nextIndex];
      if (registration) {
        let called = false;
        await registration.middleware(context, async () => {
          if (called) throw new RuntimeError("Middleware next() called more than once");
          called = true;
          await dispatch();
        });
        return;
      }
      for (const handler of handlers) await handler(context);
    };

    await dispatch();
  }

  get registeredPlugins(): readonly string[] {
    return [...this.pluginNames];
  }
  get manifests(): readonly PluginManifest[] {
    return [...this.pluginManifests.values()];
  }

  /** GitHub App webhook event subscriptions, derived from plugin manifests and direct app handlers. */
  get requiredWebhookEvents(): readonly string[] {
    const names = new Set<string>(this.handlers.keys());
    for (const manifest of this.manifests) {
      for (const event of manifest.events) names.add(event);
    }
    return [...new Set([...names].map((event) => event.split(".")[0] ?? event))].sort();
  }

  /** Strongest permission level requested across all plugins and direct application handlers. */
  get requiredPermissions(): Readonly<Record<string, PermissionLevel>> {
    const result: Record<string, PermissionLevel> = { ...this.explicitPermissions };
    for (const manifest of this.manifests) {
      for (const [permission, level] of Object.entries(manifest.permissions ?? {})) {
        if (level === "write" || result[permission] === undefined) result[permission] = level;
      }
    }
    return Object.freeze(result);
  }

  private validateRegistrationEvent(event: string): void {
    if (typeof event !== "string" || !EVENT_NAME_PATTERN.test(event)) {
      throw new PluginError(`Invalid event name: ${String(event)}`);
    }
    if (this.registrationScope && !this.registrationScope.events.has(event)) {
      throw new PluginError(
        `Plugin "${this.registrationScope.name}" registered undeclared event "${event}"`
      );
    }
  }
}

export function definePlugin<TClient = unknown>(
  definition: PluginDefinition<TClient>
): PluginDefinition<TClient> {
  return Object.freeze({
    ...definition,
    manifest: Object.freeze({
      ...definition.manifest,
      events: Object.freeze([...definition.manifest.events]),
      ...(definition.manifest.permissions
        ? { permissions: Object.freeze({ ...definition.manifest.permissions }) }
        : {})
    })
  });
}

export function defineApp<TClient = unknown>(
  setup: (app: Application<TClient>) => void | Promise<void>
) {
  return async (options: ApplicationOptions<TClient> = {}): Promise<Application<TClient>> => {
    const app = new Application<TClient>(options);
    await setup(app);
    return app;
  };
}
