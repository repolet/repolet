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
  readonly octokit: TClient;
  readonly config: unknown;
  readonly log: Logger;
}

export type EventHandler<E extends EventName = EventName, TClient = unknown> = (context: EventContext<E, TClient>) => void | Promise<void>;
export type Middleware<TClient = unknown> = (
  context: EventContext<EventName, TClient>,
  next: () => Promise<void>
) => void | Promise<void>;

export type PermissionLevel = "read" | "write";

export interface PluginManifest {
  name: string;
  version?: string;
  events: readonly EventName[];
  permissions?: Readonly<Record<string, PermissionLevel>>;
}

export interface PluginDefinition<TClient = unknown> {
  manifest: PluginManifest;
  setup(app: Application<TClient>): void | Promise<void>;
}

export interface ApplicationOptions<TClient = unknown> {
  octokitFactory?: (installationId: number) => TClient | Promise<TClient>;
  config?: unknown;
  logger?: Logger;
}

export class Application<TClient = unknown> {
  private readonly handlers = new Map<string, Array<EventHandler<EventName, TClient>>>();
  private readonly middlewares: Middleware<TClient>[] = [];
  private readonly pluginNames = new Set<string>();
  private readonly pluginManifests = new Map<string, PluginManifest>();
  private registrationScope: { name: string; events: Set<string> } | undefined;
  private readonly octokitFactory: ApplicationOptions<TClient>["octokitFactory"];
  private readonly config: unknown;
  private readonly logger: Logger;

  constructor(options: ApplicationOptions<TClient> = {}) {
    this.octokitFactory = options.octokitFactory;
    this.config = options.config ?? {};
    this.logger = options.logger ?? noopLogger;
  }

  on<E extends EventName>(event: E, handler: EventHandler<E, TClient>): this {
    if (this.registrationScope && !this.registrationScope.events.has(event)) {
      throw new PluginError(`Plugin "${this.registrationScope.name}" registered undeclared event "${event}"`);
    }
    const existing = this.handlers.get(event) ?? [];
    existing.push(handler as EventHandler<EventName, TClient>);
    this.handlers.set(event, existing);
    return this;
  }

  use(middleware: Middleware<TClient>): this {
    this.middlewares.push(middleware);
    return this;
  }

  async register(plugin: PluginDefinition<TClient>): Promise<this> {
    const { name, events } = plugin.manifest;
    if (!name || !/^[a-z0-9][a-z0-9._-]*$/i.test(name)) {
      throw new PluginError(`Invalid plugin name: ${name || "<empty>"}`);
    }
    if (this.pluginNames.has(name)) throw new PluginError(`Plugin already registered: ${name}`);
    if (!Array.isArray(events) || events.length === 0 || events.some((event) => typeof event !== "string" || event.length === 0)) {
      throw new PluginError(`Plugin "${name}" must declare at least one valid event`);
    }
    for (const [permission, level] of Object.entries(plugin.manifest.permissions ?? {})) {
      if (!/^[a-z][a-z0-9_]*$/i.test(permission) || (level !== "read" && level !== "write")) {
        throw new PluginError(`Plugin "${name}" declares an invalid permission requirement`);
      }
    }
    if (this.registrationScope) throw new PluginError("Nested or concurrent plugin registration is not supported");
    const previousHandlers = new Map([...this.handlers].map(([event, registered]) => [event, [...registered]]));
    const previousMiddlewareCount = this.middlewares.length;
    this.pluginNames.add(name);
    this.registrationScope = { name, events: new Set(events) };
    try {
      await plugin.setup(this);
      this.pluginManifests.set(name, Object.freeze({
        ...plugin.manifest,
        events: Object.freeze([...events]),
        ...(plugin.manifest.permissions ? { permissions: Object.freeze({ ...plugin.manifest.permissions }) } : {})
      }));
      this.logger.info("Plugin registered", { plugin: name, events });
      return this;
    } catch (error) {
      this.pluginNames.delete(name);
      this.pluginManifests.delete(name);
      this.handlers.clear();
      for (const [event, registered] of previousHandlers) this.handlers.set(event, registered);
      this.middlewares.splice(previousMiddlewareCount);
      throw new PluginError(`Plugin "${name}" failed during setup`, { cause: error });
    } finally {
      this.registrationScope = undefined;
    }
  }

  async receive<P>(envelope: EventEnvelope<P>): Promise<void> {
    const handlers = this.handlers.get(envelope.eventName) ?? [];
    if (handlers.length === 0) {
      this.logger.debug("No handlers registered for event", { event: envelope.eventName, deliveryId: envelope.id });
      return;
    }

    let octokit: TClient;
    if (envelope.installationId !== undefined && this.octokitFactory) {
      octokit = await this.octokitFactory(envelope.installationId);
    } else {
      octokit = undefined as TClient;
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

    let nextIndex = -1;
    const dispatch = async (): Promise<void> => {
      nextIndex += 1;
      const middleware = this.middlewares[nextIndex];
      if (middleware) {
        let called = false;
        await middleware(context, async () => {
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

  /** Event subscriptions in GitHub's App settings format (for example, `issues`, not `issues.opened`). */
  get requiredWebhookEvents(): readonly string[] {
    return [...new Set(this.manifests.flatMap((manifest) => manifest.events.map((event) => String(event).split(".")[0] ?? String(event))))].sort();
  }

  /** Strongest permission level requested across all registered plugins. */
  get requiredPermissions(): Readonly<Record<string, PermissionLevel>> {
    const result: Record<string, PermissionLevel> = {};
    for (const manifest of this.manifests) {
      for (const [permission, level] of Object.entries(manifest.permissions ?? {})) {
        if (level !== "read" && level !== "write") throw new PluginError(`Plugin "${manifest.name}" declares invalid permission level for "${permission}"`);
        if (level === "write" || result[permission] === undefined) result[permission] = level;
      }
    }
    return Object.freeze(result);
  }
}

export function definePlugin<TClient = unknown>(definition: PluginDefinition<TClient>): PluginDefinition<TClient> {
  return Object.freeze({ ...definition, manifest: Object.freeze({ ...definition.manifest, events: [...definition.manifest.events] }) });
}

export function defineApp<TClient = unknown>(setup: (app: Application<TClient>) => void | Promise<void>) {
  return async (options: ApplicationOptions<TClient> = {}): Promise<Application<TClient>> => {
    const app = new Application<TClient>(options);
    await setup(app);
    return app;
  };
}
