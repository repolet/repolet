import { randomUUID } from "node:crypto";
import { Application, noopLogger, type ApplicationOptions } from "@octoforge/core";
import type { EventEnvelope, EventName } from "@octoforge/core";

export interface TestAppOptions<TClient = unknown> {
  octokit?: TClient;
  config?: unknown;
  octokitFactory?: ApplicationOptions<TClient>["octokitFactory"];
}

export function createTestApp<TClient = unknown>(
  options: TestAppOptions<TClient> = {}
): Application<TClient> {
  return new Application<TClient>({
    config: options.config ?? {},
    logger: noopLogger,
    ...(options.octokitFactory ? { octokitFactory: options.octokitFactory } : {}),
    ...(options.octokit !== undefined ? { octokitFactory: () => options.octokit as TClient } : {})
  });
}

export function mockWebhook<P = Record<string, unknown>>(
  eventName: EventName,
  payload: P,
  options: { id?: string; installationId?: number; repositoryId?: number; receivedAt?: Date } = {}
): EventEnvelope<P> {
  const record =
    payload !== null && typeof payload === "object" ? (payload as Record<string, unknown>) : {};
  return {
    id: options.id ?? `test-${randomUUID()}`,
    eventName,
    ...(typeof record["action"] === "string" ? { action: record["action"] } : {}),
    ...(options.installationId !== undefined ? { installationId: options.installationId } : {}),
    ...(options.repositoryId !== undefined ? { repositoryId: options.repositoryId } : {}),
    receivedAt: (options.receivedAt ?? new Date()).toISOString(),
    payload
  };
}

export interface RecordedCall {
  method: string;
  args: unknown[];
}

/** A lightweight Proxy-based mock; methods resolve to { data: {} } and record their call paths. */
export function createMockOctokit(): { octokit: Record<string, unknown>; calls: RecordedCall[] } {
  const calls: RecordedCall[] = [];
  const createProxy = (path: string): object =>
    new Proxy(
      function () {
        /* callable proxy target */
      },
      {
        get(_target, property) {
          if (property === "then") return undefined;
          const name = String(property);
          const nextPath = path ? `${path}.${name}` : name;
          return createProxy(nextPath);
        },
        apply(_target, _thisArg, args) {
          calls.push({ method: path, args });
          return Promise.resolve({ data: {} });
        }
      }
    );
  return { octokit: createProxy("") as Record<string, unknown>, calls };
}

export function expectEvent(envelope: EventEnvelope, eventName: EventName): void {
  if (envelope.eventName !== eventName)
    throw new Error(`Expected event ${eventName}, received ${envelope.eventName}`);
}
