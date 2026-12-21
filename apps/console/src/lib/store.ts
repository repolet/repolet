import type { AppDraft, SavedApp } from "./types";

const APPS_KEY = "octoforge.console.apps.v1";
const THEME_KEY = "octoforge.console.theme.v1";

const defaults: AppDraft = {
  id: "",
  name: "OctoForge Awesome Bot",
  description: "Automate issues, pull requests, and workflows with OctoForge.",
  homepageUrl: "https://octoforge.dev",
  webhookUrl: "https://your-domain.com/webhooks/github",
  callbackUrl: "https://your-domain.com/auth/callback",
  publicEmail: "support@octoforge.dev",
  logoDataUrl: "",
  permissions: { issues: "write", pull_requests: "write", metadata: "read" },
  events: ["issues", "issue_comment", "pull_request"],
  installScope: "selected",
  requestUserAuthorization: false,
  createdAt: "",
  updatedAt: ""
};

let memoryApps: SavedApp[] = [];

function storageAvailable(): boolean {
  try {
    const key = "__octoforge_storage_test__";
    window.localStorage.setItem(key, "1");
    window.localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export function createDefaultDraft(): AppDraft {
  return structuredClone(defaults);
}

export function getApps(): SavedApp[] {
  if (!storageAvailable()) return structuredClone(memoryApps);
  try {
    const raw = window.localStorage.getItem(APPS_KEY);
    if (!raw) return [];
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value.filter(isSavedApp).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    return [];
  }
}

function isSavedApp(value: unknown): value is SavedApp {
  if (value === null || typeof value !== "object") return false;
  const item = value as Partial<SavedApp>;
  return (
    typeof item.id === "string" &&
    typeof item.name === "string" &&
    typeof item.description === "string" &&
    typeof item.homepageUrl === "string" &&
    typeof item.webhookUrl === "string" &&
    Array.isArray(item.events) &&
    typeof item.permissions === "object" &&
    item.permissions !== null &&
    (item.status === "Draft" || item.status === "Manifest exported") &&
    (item.source === "console" || item.source === "import")
  );
}

export function saveApp(
  draft: AppDraft,
  status: SavedApp["status"] = "Draft",
  source: SavedApp["source"] = "console"
): SavedApp {
  const now = new Date().toISOString();
  const apps = getApps();
  const previous = apps.find((item) => item.id === draft.id);
  const saved: SavedApp = {
    ...structuredClone(draft),
    id: draft.id || crypto.randomUUID(),
    createdAt: previous?.createdAt || draft.createdAt || now,
    updatedAt: now,
    status,
    source
  };
  const next = [saved, ...apps.filter((item) => item.id !== saved.id)];
  memoryApps = next;
  if (storageAvailable()) {
    try {
      window.localStorage.setItem(APPS_KEY, JSON.stringify(next));
    } catch {
      /* Keep this session's in-memory copy. */
    }
  }
  return saved;
}

export function deleteApp(id: string): void {
  const next = getApps().filter((item) => item.id !== id);
  memoryApps = next;
  if (storageAvailable()) {
    try {
      window.localStorage.setItem(APPS_KEY, JSON.stringify(next));
    } catch {
      /* Best-effort local persistence. */
    }
  }
}

export function getTheme(): "light" | "dark" {
  try {
    return window.localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

export function setTheme(theme: "light" | "dark"): void {
  document.documentElement.dataset.theme = theme;
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* Theme remains active for this page. */
  }
}

export function isLocalPersistence(): boolean {
  return storageAvailable();
}
