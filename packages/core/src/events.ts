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

export interface GitHubEventPayloadMap {
  "issues.opened": { action: "opened"; issue: GitHubIssue; repository: GitHubRepository; installation?: GitHubInstallation };
  "issues.edited": { action: "edited"; issue: GitHubIssue; repository: GitHubRepository; installation?: GitHubInstallation };
  "issues.labeled": { action: "labeled"; issue: GitHubIssue; label: { name: string }; repository: GitHubRepository; installation?: GitHubInstallation };
  "pull_request.opened": { action: "opened"; pull_request: GitHubPullRequest; repository: GitHubRepository; installation?: GitHubInstallation };
  "pull_request.synchronize": { action: "synchronize"; pull_request: GitHubPullRequest; repository: GitHubRepository; installation?: GitHubInstallation };
  "issue_comment.created": { action: "created"; issue: GitHubIssue | GitHubPullRequest; comment: { id: number; body: string; user: GitHubUser }; repository: GitHubRepository; installation?: GitHubInstallation };
  "release.published": { action: "published"; release: { id: number; tag_name: string; name: string | null }; repository: GitHubRepository; installation?: GitHubInstallation };
  push: { ref: string; before: string; after: string; repository: GitHubRepository; installation?: GitHubInstallation };
  "installation.created": { action: "created"; installation: GitHubInstallation; repositories?: GitHubRepository[] };
  "installation.deleted": { action: "deleted"; installation: GitHubInstallation };
}

export type KnownEventName = keyof GitHubEventPayloadMap;
export type EventName = KnownEventName | (string & {});
export type PayloadFor<E extends EventName> = E extends KnownEventName ? GitHubEventPayloadMap[E] : Record<string, unknown>;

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
  if (installation === null || typeof installation !== "object" || Array.isArray(installation)) return undefined;
  const id = (installation as Record<string, unknown>)["id"];
  return typeof id === "number" && Number.isSafeInteger(id) && id > 0 ? id : undefined;
}

export function extractRepositoryId(payload: unknown): number | undefined {
  if (payload === null || typeof payload !== "object" || Array.isArray(payload)) return undefined;
  const repository = (payload as Record<string, unknown>)["repository"];
  if (repository === null || typeof repository !== "object" || Array.isArray(repository)) return undefined;
  const id = (repository as Record<string, unknown>)["id"];
  return typeof id === "number" && Number.isSafeInteger(id) && id > 0 ? id : undefined;
}
