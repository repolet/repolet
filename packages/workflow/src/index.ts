import type { EventEnvelope } from "@octoforge/core";

export interface WorkflowContext {
  workflowId: string;
  executionId: string;
  envelope: EventEnvelope;
  signal: AbortSignal;
}
export interface WorkflowAction {
  run(input: unknown, context: WorkflowContext): Promise<unknown>;
}
export interface WorkflowStep {
  id: string;
  action: string;
  input?: unknown;
  when?: (
    context: WorkflowContext,
    previous: Readonly<Record<string, unknown>>
  ) => boolean | Promise<boolean>;
  timeoutMs?: number;
  retries?: number;
  onError?: "stop" | "continue";
}
export interface WorkflowDefinition {
  id: string;
  version: string;
  trigger: string;
  steps: readonly WorkflowStep[];
  enabled?: boolean;
}
export interface WorkflowExecutionStore {
  claim(executionId: string): Promise<"claimed" | "complete" | "busy">;
  complete(
    executionId: string,
    status: "succeeded" | "failed",
    result: WorkflowRunResult
  ): Promise<void>;
  getStatus?(executionId: string): "running" | "succeeded" | "failed" | undefined;
}
export interface WorkflowRunResult {
  workflowId: string;
  executionId: string;
  status: "succeeded" | "failed" | "skipped";
  outputs: Record<string, unknown>;
  skipped: string[];
  errors: Array<{ stepId: string; message: string }>;
}
export class InMemoryWorkflowExecutionStore implements WorkflowExecutionStore {
  private readonly states = new Map<
    string,
    { status: "running" | "succeeded" | "failed"; updatedAt: number }
  >();
  constructor(private readonly options: { maxEntries?: number; retentionMs?: number } = {}) {
    if (
      !Number.isSafeInteger(options.maxEntries ?? 10_000) ||
      (options.maxEntries ?? 10_000) < 1 ||
      !Number.isSafeInteger(options.retentionMs ?? 86_400_000) ||
      (options.retentionMs ?? 86_400_000) < 1
    )
      throw new TypeError("Invalid workflow execution store limits");
  }
  async claim(id: string): Promise<"claimed" | "complete" | "busy"> {
    this.prune();
    const state = this.states.get(id);
    if (state?.status === "succeeded") return "complete";
    if (state?.status === "running") return "busy";
    if (!state && this.states.size >= (this.options.maxEntries ?? 10_000))
      throw new Error("In-memory workflow execution store is full; use a durable store");
    this.states.set(id, { status: "running", updatedAt: Date.now() });
    return "claimed";
  }
  async complete(id: string, status: "succeeded" | "failed") {
    this.states.set(id, { status, updatedAt: Date.now() });
  }
  getStatus(id: string) {
    return this.states.get(id)?.status;
  }
  private prune() {
    const cutoff = Date.now() - (this.options.retentionMs ?? 86_400_000);
    for (const [id, state] of this.states) {
      if (state.status !== "running" && state.updatedAt < cutoff) this.states.delete(id);
    }
  }
}

export function validateWorkflowDefinition(definition: WorkflowDefinition) {
  if (!/^[a-z][a-z0-9_.-]{1,100}$/.test(definition.id))
    throw new TypeError("Workflow id is invalid");
  if (!/^\d+\.\d+\.\d+$/.test(definition.version))
    throw new TypeError("Workflow version must be semantic version x.y.z");
  if (!/^[a-z][a-z0-9_]*(?:\.[a-z0-9_]+)?$/.test(definition.trigger))
    throw new TypeError("Workflow trigger is invalid");
  if (!Array.isArray(definition.steps) || definition.steps.length > 100)
    throw new TypeError("Workflow must contain 0-100 steps");
  const ids = new Set<string>();
  for (const step of definition.steps) {
    if (!/^[a-z][a-z0-9_-]{0,63}$/.test(step.id) || ids.has(step.id))
      throw new TypeError(`Invalid or duplicate workflow step id: ${step.id}`);
    ids.add(step.id);
    if (!/^[a-z][a-z0-9_.-]{1,100}$/.test(step.action))
      throw new TypeError(`Invalid action name for step ${step.id}`);
    if (
      step.timeoutMs !== undefined &&
      (!Number.isSafeInteger(step.timeoutMs) || step.timeoutMs < 100 || step.timeoutMs > 300_000)
    )
      throw new TypeError(`Invalid timeout for step ${step.id}`);
    if (
      step.retries !== undefined &&
      (!Number.isSafeInteger(step.retries) || step.retries < 0 || step.retries > 10)
    )
      throw new TypeError(`Invalid retry count for step ${step.id}`);
  }
}
async function executeWithTimeout(
  action: WorkflowAction,
  input: unknown,
  context: Omit<WorkflowContext, "signal">,
  timeoutMs: number
): Promise<unknown> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const error = new Error(`Workflow step timed out after ${timeoutMs}ms`);
      controller.abort(error);
      reject(error);
    }, timeoutMs);
  });
  try {
    return await Promise.race([
      action.run(input, { ...context, signal: controller.signal }),
      timeout
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
function message(error: unknown) {
  return (error instanceof Error ? error.message : String(error))
    .slice(0, 1000)
    .replace(/\bgh[pousr]_[A-Za-z0-9_]{20,}\b/g, "[REDACTED]")
    .replace(/\bBearer\s+\S+/gi, "Bearer [REDACTED]");
}

export class WorkflowEngine {
  private readonly definitions = new Map<string, WorkflowDefinition>();
  constructor(
    private readonly actions: Readonly<Record<string, WorkflowAction>>,
    private readonly store: WorkflowExecutionStore = new InMemoryWorkflowExecutionStore(),
    private readonly options: { baseRetryMs?: number; maxRetryMs?: number } = {}
  ) {
    for (const [key, value] of Object.entries({
      baseRetryMs: options.baseRetryMs ?? 250,
      maxRetryMs: options.maxRetryMs ?? 30_000
    })) {
      if (!Number.isSafeInteger(value) || value < 1 || value > 300_000)
        throw new TypeError(`${key} must be an integer between 1 and 300000`);
    }
  }
  register(definition: WorkflowDefinition) {
    validateWorkflowDefinition(definition);
    for (const step of definition.steps)
      if (!this.actions[step.action]) throw new Error(`Unknown workflow action: ${step.action}`);
    if (this.definitions.has(definition.id))
      throw new Error(`Workflow already registered: ${definition.id}`);
    this.definitions.set(definition.id, {
      ...definition,
      steps: definition.steps.map((step) => ({
        ...step,
        ...(step.input !== undefined ? { input: structuredClone(step.input) } : {})
      }))
    });
    return this;
  }
  list() {
    return [...this.definitions.values()].map((d) => ({
      ...d,
      steps: d.steps.map((step) => ({
        ...step,
        ...(step.input !== undefined ? { input: structuredClone(step.input) } : {})
      }))
    }));
  }
  async run(envelope: EventEnvelope): Promise<WorkflowRunResult[]> {
    const matching = [...this.definitions.values()].filter(
      (d) =>
        d.enabled !== false &&
        (d.trigger === envelope.eventName || d.trigger === envelope.eventName.split(".")[0])
    );
    return Promise.all(matching.map((definition) => this.runOne(definition, envelope)));
  }
  private async runOne(
    definition: WorkflowDefinition,
    envelope: EventEnvelope
  ): Promise<WorkflowRunResult> {
    const executionId = `workflow:${definition.id}:${envelope.id}`;
    const claim = await this.store.claim(executionId);
    const outputs: Record<string, unknown> = {};
    const skipped: string[] = [];
    const errors: Array<{ stepId: string; message: string }> = [];
    if (claim !== "claimed") {
      const previous = this.store.getStatus?.(executionId);
      return {
        workflowId: definition.id,
        executionId,
        status:
          previous === "failed" ? "failed" : previous === "succeeded" ? "succeeded" : "skipped",
        outputs,
        skipped,
        errors
      };
    }
    const baseContext: Omit<WorkflowContext, "signal"> = {
      workflowId: definition.id,
      executionId,
      envelope
    };
    let failed = false;
    for (const step of definition.steps) {
      const context: WorkflowContext = { ...baseContext, signal: new AbortController().signal };
      try {
        if (step.when && !(await step.when(context, outputs))) {
          skipped.push(step.id);
          continue;
        }
        const action = this.actions[step.action]!;
        const retries = step.retries ?? 0;
        let attempt = 0;
        let result: unknown;
        while (true) {
          try {
            result = await executeWithTimeout(
              action,
              step.input ?? {},
              baseContext,
              step.timeoutMs ?? 30_000
            );
            break;
          } catch (error) {
            if (attempt >= retries) throw error;
            attempt++;
            await new Promise((resolve) =>
              setTimeout(
                resolve,
                Math.min(
                  this.options.maxRetryMs ?? 30_000,
                  (this.options.baseRetryMs ?? 250) * 2 ** (attempt - 1)
                )
              )
            );
          }
        }
        outputs[step.id] = result;
      } catch (error) {
        errors.push({ stepId: step.id, message: message(error) });
        if ((step.onError ?? "stop") === "stop") {
          failed = true;
          break;
        }
      }
    }
    const finalStatus: "succeeded" | "failed" = failed ? "failed" : "succeeded";
    const result: WorkflowRunResult = {
      workflowId: definition.id,
      executionId,
      status: finalStatus,
      outputs,
      skipped,
      errors
    };
    await this.store.complete(executionId, finalStatus, result);
    return result;
  }
}
