export interface GitHubUser {
  id: number;
  login: string;
  type?: string;
}

export interface GitHubRepository {
  id: number;
  name: string;
  full_name: string;
  owner: GitHubUser;
  private?: boolean;
  default_branch?: string;
}

export interface GitHubIssue {
  id: number;
  number: number;
  title: string;
  body: string | null;
  state: "open" | "closed";
  user?: GitHubUser;
  labels?: Array<{ name: string }>;
}

export interface GitHubPullRequest extends GitHubIssue {
  head: { ref: string; sha: string };
  base: { ref: string; sha: string };
  draft?: boolean;
}

export interface GitHubInstallation {
  id: number;
  account?: GitHubUser;
  repository_selection?: "all" | "selected";
}

/** Common properties shared by webhook event payloads not yet modeled in detail. */
export interface GenericGitHubPayload extends Record<string, unknown> {
  action?: string;
  installation?: GitHubInstallation;
  repository?: GitHubRepository;
  sender?: GitHubUser;
}

export interface GitHubEventPayloadMap {
  "issues.opened": {
    action: "opened";
    issue: GitHubIssue;
    repository: GitHubRepository;
    installation?: GitHubInstallation;
  };
  "issues.edited": {
    action: "edited";
    issue: GitHubIssue;
    repository: GitHubRepository;
    installation?: GitHubInstallation;
  };
  "issues.closed": {
    action: "closed";
    issue: GitHubIssue;
    repository: GitHubRepository;
    installation?: GitHubInstallation;
  };
  "issues.reopened": {
    action: "reopened";
    issue: GitHubIssue;
    repository: GitHubRepository;
    installation?: GitHubInstallation;
  };
  "issues.labeled": {
    action: "labeled";
    issue: GitHubIssue;
    label: { name: string };
    repository: GitHubRepository;
    installation?: GitHubInstallation;
  };
  "pull_request.edited": {
    action: "edited";
    changes?: Record<string, unknown>;
    pull_request: GitHubPullRequest;
    repository: GitHubRepository;
    installation?: GitHubInstallation;
  };
  "pull_request.opened": {
    action: "opened";
    pull_request: GitHubPullRequest;
    repository: GitHubRepository;
    installation?: GitHubInstallation;
  };
  "pull_request.synchronize": {
    action: "synchronize";
    pull_request: GitHubPullRequest;
    repository: GitHubRepository;
    installation?: GitHubInstallation;
  };
  "pull_request.closed": {
    action: "closed";
    pull_request: GitHubPullRequest;
    repository: GitHubRepository;
    installation?: GitHubInstallation;
  };
  "pull_request.reopened": {
    action: "reopened";
    pull_request: GitHubPullRequest;
    repository: GitHubRepository;
    installation?: GitHubInstallation;
  };
  "pull_request_review.submitted": GenericGitHubPayload & {
    action: "submitted";
    review: Record<string, unknown>;
  };
  "pull_request_review_comment.created": GenericGitHubPayload & {
    action: "created";
    comment: Record<string, unknown>;
  };
  "issue_comment.created": {
    action: "created";
    issue: GitHubIssue | GitHubPullRequest;
    comment: { id: number; body: string; user: GitHubUser };
    repository: GitHubRepository;
    installation?: GitHubInstallation;
  };
  "release.published": {
    action: "published";
    release: { id: number; tag_name: string; name: string | null };
    repository: GitHubRepository;
    installation?: GitHubInstallation;
  };
  "check_run.completed": GenericGitHubPayload & {
    action: "completed";
    check_run: Record<string, unknown>;
  };
  "check_suite.completed": GenericGitHubPayload & {
    action: "completed";
    check_suite: Record<string, unknown>;
  };
  "workflow_run.completed": GenericGitHubPayload & {
    action: "completed";
    workflow_run: Record<string, unknown>;
  };
  "workflow_job.completed": GenericGitHubPayload & {
    action: "completed";
    workflow_job: Record<string, unknown>;
  };
  "deployment.created": GenericGitHubPayload & {
    action: "created";
    deployment: Record<string, unknown>;
  };
  "deployment_status.created": GenericGitHubPayload & {
    action: "created";
    deployment_status: Record<string, unknown>;
  };
  "discussion.created": GenericGitHubPayload & {
    action: "created";
    discussion: Record<string, unknown>;
  };
  "discussion_comment.created": GenericGitHubPayload & {
    action: "created";
    comment: Record<string, unknown>;
  };
  "installation.created": {
    action: "created";
    installation: GitHubInstallation;
    repositories?: GitHubRepository[];
  };
  "installation.deleted": { action: "deleted"; installation: GitHubInstallation };
  "installation_repositories.added": GenericGitHubPayload & {
    action: "added";
    repositories_added: GitHubRepository[];
  };
  "installation_repositories.removed": GenericGitHubPayload & {
    action: "removed";
    repositories_removed: GitHubRepository[];
  };
  "repository.created": GenericGitHubPayload & { action: "created"; repository: GitHubRepository };
  "repository.deleted": GenericGitHubPayload & { action: "deleted"; repository: GitHubRepository };
  push: {
    ref: string;
    before: string;
    after: string;
    repository: GitHubRepository;
    installation?: GitHubInstallation;
  };
  create: GenericGitHubPayload & { ref: string; ref_type: "branch" | "tag" };
  delete: GenericGitHubPayload & { ref: string; ref_type: "branch" | "tag" };
  fork: GenericGitHubPayload & { forkee: GitHubRepository };
  ping: GenericGitHubPayload & { zen?: string; hook_id?: number };
}

export type KnownEventName = keyof GitHubEventPayloadMap;
/** Unknown/future GitHub events remain available with a generic payload fallback. */
export type EventName = KnownEventName | (string & {});
export type PayloadFor<E extends EventName> = E extends KnownEventName
  ? GitHubEventPayloadMap[E]
  : GenericGitHubPayload;

export interface EventEnvelope<P = unknown> {
  id: string;
  eventName: string;
  action?: string;
  installationId?: number;
  repositoryId?: number;
  receivedAt: string;
  payload: P;
}

export function normalizeEventName(eventHeader: string, payload: unknown): string {
  if (payload === null || typeof payload !== "object" || Array.isArray(payload)) return eventHeader;
  const action = (payload as Record<string, unknown>)["action"];
  return typeof action === "string" && action.length > 0 ? `${eventHeader}.${action}` : eventHeader;
}

export function extractInstallationId(payload: unknown): number | undefined {
  if (payload === null || typeof payload !== "object" || Array.isArray(payload)) return undefined;
  const installation = (payload as Record<string, unknown>)["installation"];
  if (installation === null || typeof installation !== "object" || Array.isArray(installation))
    return undefined;
  const id = (installation as Record<string, unknown>)["id"];
  return typeof id === "number" && Number.isSafeInteger(id) && id > 0 ? id : undefined;
}

export function extractRepositoryId(payload: unknown): number | undefined {
  if (payload === null || typeof payload !== "object" || Array.isArray(payload)) return undefined;
  const repository = (payload as Record<string, unknown>)["repository"];
  if (repository === null || typeof repository !== "object" || Array.isArray(repository))
    return undefined;
  const id = (repository as Record<string, unknown>)["id"];
  return typeof id === "number" && Number.isSafeInteger(id) && id > 0 ? id : undefined;
}
