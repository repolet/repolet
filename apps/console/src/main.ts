import {
  buildManifest,
  downloadManifest,
  draftFromManifest,
  postManifestToGitHub,
  validateStep
} from "./lib/manifest";
import {
  createDefaultDraft,
  deleteApp,
  getApps,
  getTheme,
  isLocalPersistence,
  saveApp,
  setTheme
} from "./lib/store";
import { renderShell, type RenderState } from "./render";
import type { PermissionLevel, RouteKey } from "./lib/types";
import { PERMISSIONS } from "./lib/catalog";
import "./styles.css";

const root = document.querySelector<HTMLDivElement>("#app");
if (!root) throw new Error("OctoForge console root element was not found.");

const routeMap: Record<string, RouteKey> = {
  dashboard: "dashboard",
  apps: "apps",
  installations: "installations",
  plugins: "plugins",
  workflows: "workflows",
  schedules: "schedules",
  deliveries: "deliveries",
  replays: "replays",
  analytics: "analytics",
  settings: "settings"
};

const state: RenderState = {
  route: "dashboard",
  step: 0,
  draft: createDefaultDraft(),
  sidebarOpen: false,
  search: ""
};

let toastTimer: ReturnType<typeof setTimeout> | undefined;
let fileReader: FileReader | undefined;

function routeFromHash(): RouteKey {
  const path = window.location.hash.replace(/^#\/?/, "").split("?")[0] ?? "dashboard";
  if (path === "apps/new" || path.startsWith("apps/edit/")) return "builder";
  return routeMap[path] ?? "dashboard";
}

function setRoute(route: RouteKey, path?: string): void {
  state.route = route;
  state.sidebarOpen = false;
  const hash = path ?? (route === "builder" ? "/apps/new" : `/${route}`);
  if (window.location.hash !== `#${hash}`) window.location.hash = hash;
  render();
}

function render(): void {
  if (!root) return;
  root.innerHTML = renderShell(state);
  document.documentElement.dataset.theme = getTheme();
  document.title = `${state.route === "builder" ? "Create GitHub App" : labelForRoute(state.route)} · OctoForge`;
}

function labelForRoute(route: RouteKey): string {
  const labels: Record<RouteKey, string> = {
    dashboard: "Dashboard",
    apps: "GitHub Apps",
    builder: "Create GitHub App",
    installations: "Installations",
    plugins: "Plugins",
    workflows: "Workflows",
    schedules: "Schedules",
    deliveries: "Deliveries",
    replays: "Replays",
    analytics: "Analytics",
    settings: "Settings"
  };
  return labels[route];
}

function toast(message: string, tone: "success" | "error" | "info" = "success"): void {
  const region = document.querySelector<HTMLDivElement>("#toast-region");
  if (!region) return;
  if (toastTimer) clearTimeout(toastTimer);
  region.innerHTML = `<div class="toast toast-${tone}"><span class="toast-symbol">${tone === "success" ? "✓" : tone === "error" ? "!" : "i"}</span><span>${escapeHtml(message)}</span><button data-action="dismiss-toast" aria-label="Dismiss notification">×</button></div>`;
  toastTimer = setTimeout(() => {
    region.innerHTML = "";
  }, 4200);
}

function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] ??
      character
  );
}

function newApp(): void {
  state.draft = createDefaultDraft();
  state.step = 0;
  setRoute("builder", "/apps/new");
}

function editApp(id: string): void {
  const app = getApps().find((item) => item.id === id);
  if (!app) return toast("This saved app could not be found.", "error");
  state.draft = structuredClone(app);
  state.step = 0;
  setRoute("builder", `/apps/edit/${encodeURIComponent(id)}`);
}

function saveDraft(): void {
  const saved = saveApp(state.draft, "Draft", state.draft.id ? "console" : "console");
  state.draft = structuredClone(saved);
  toast("App draft saved in this browser.");
}

function updatePreview(): void {
  const name = document.querySelector<HTMLElement>("[data-preview-name]");
  const description = document.querySelector<HTMLElement>("[data-preview-description]");
  const homepage = document.querySelector<HTMLAnchorElement>("[data-preview-homepage]");
  if (name) name.textContent = state.draft.name || "Your GitHub App";
  if (description)
    description.textContent = state.draft.description || "Your app description will appear here.";
  if (homepage) {
    homepage.textContent = `${state.draft.homepageUrl || "Homepage URL"} ↗`;
    try {
      const url = new URL(state.draft.homepageUrl);
      homepage.href = url.protocol === "https:" ? url.toString() : "#";
    } catch {
      homepage.href = "#";
    }
  }
}

function clearFieldError(field: string): void {
  const element = document.querySelector<HTMLElement>(`[data-error="${CSS.escape(field)}"]`);
  if (element) element.textContent = "";
  const input = document.querySelector<HTMLElement>(`[data-field="${CSS.escape(field)}"]`);
  input?.classList.remove("field-invalid");
}

function validateCurrentStep(): boolean {
  const issues = validateStep(state.draft, state.step);
  document.querySelectorAll<HTMLElement>("[data-error]").forEach((element) => {
    element.textContent = "";
  });
  document
    .querySelectorAll<HTMLElement>(".field-invalid")
    .forEach((element) => element.classList.remove("field-invalid"));
  if (!issues.length) return true;
  for (const issue of issues) {
    const message = document.querySelector<HTMLElement>(
      `[data-error="${CSS.escape(issue.field)}"]`
    );
    if (message) message.textContent = issue.message;
    const input = document.querySelector<HTMLElement>(`[data-field="${CSS.escape(issue.field)}"]`);
    input?.classList.add("field-invalid");
  }
  toast(issues[0]?.message ?? "Please review this step.", "error");
  const target = document.querySelector<HTMLElement>(
    `[data-field="${CSS.escape(issues[0]?.field ?? "")}"]`
  );
  target?.focus();
  return false;
}

function continueStep(): void {
  if (!validateCurrentStep()) return;
  if (state.step < 4) {
    state.step += 1;
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
    return;
  }
  const saved = saveApp(state.draft, "Draft");
  state.draft = structuredClone(saved);
  toast("GitHub App draft saved. Export the manifest to register it with GitHub.");
  setRoute("apps");
}

function goBack(): void {
  if (state.step > 0) {
    state.step -= 1;
    render();
  } else {
    setRoute("apps");
  }
}

function exportManifest(): void {
  if (
    !validateStep(state.draft, 0).length &&
    validateStep(state.draft, 1).length === 0 &&
    validateStep(state.draft, 2).length === 0
  ) {
    downloadManifest(buildManifest(state.draft), `${slugify(state.draft.name)}-manifest.json`);
    saveApp(state.draft, "Manifest exported");
    toast("GitHub App manifest exported.");
  } else {
    toast("Complete the required app information, permissions, and events first.", "error");
  }
}

function createOnGitHub(): void {
  if (!validateBasicWizard()) return;
  try {
    postManifestToGitHub(buildManifest(state.draft));
    saveApp(state.draft, "Manifest exported");
    toast("Manifest sent to GitHub. Finish registration in the new tab.", "info");
  } catch {
    toast("Could not open GitHub registration. Export the manifest instead.", "error");
  }
}

function validateBasicWizard(): boolean {
  for (let step = 0; step < 3; step += 1) {
    const issues = validateStep(state.draft, step);
    if (issues.length) {
      state.step = step;
      render();
      validateCurrentStep();
      return false;
    }
  }
  return true;
}

function slugify(value: string): string {
  const slug = value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return slug || "github-app";
}

function importManifestFile(file: File): void {
  if (file.size > 512_000) return toast("Manifest files must be smaller than 500 KB.", "error");
  fileReader?.abort();
  fileReader = new FileReader();
  fileReader.onload = () => {
    try {
      const parsed: unknown = JSON.parse(String(fileReader?.result ?? ""));
      state.draft = draftFromManifest(parsed);
      state.step = 0;
      setRoute("builder", "/apps/new");
      toast("Manifest imported. Review every permission and webhook event before registration.");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Invalid GitHub App manifest.", "error");
    }
  };
  fileReader.onerror = () => toast("Could not read the manifest file.", "error");
  fileReader.readAsText(file);
}

async function loadLogo(file: File): Promise<void> {
  if (!["image/png", "image/jpeg"].includes(file.type))
    return toast("Upload a PNG or JPG image.", "error");
  if (file.size > 1_000_000) return toast("Logo must be smaller than 1 MB.", "error");
  try {
    const bitmap = await createImageBitmap(file);
    if (bitmap.width > 2048 || bitmap.height > 2048) {
      bitmap.close();
      return toast("Logo dimensions must not exceed 2048 × 2048 pixels.", "error");
    }
    bitmap.close();
    const reader = new FileReader();
    reader.onload = () => {
      state.draft.logoDataUrl = String(reader.result ?? "");
      render();
      toast("App logo added to this local draft.");
    };
    reader.onerror = () => toast("Could not read the logo image.", "error");
    reader.readAsDataURL(file);
  } catch {
    toast("That image could not be decoded.", "error");
  }
}

function setField(field: string, value: string): void {
  switch (field) {
    case "name":
      state.draft.name = value;
      break;
    case "description":
      state.draft.description = value;
      break;
    case "homepageUrl":
      state.draft.homepageUrl = value;
      break;
    case "webhookUrl":
      state.draft.webhookUrl = value;
      break;
    case "callbackUrl":
      state.draft.callbackUrl = value;
      break;
    case "publicEmail":
      state.draft.publicEmail = value;
      break;
    default:
      return;
  }
  clearFieldError(field);
  updatePreview();
}

function suggestEvents(): void {
  const selected = new Set(state.draft.events);
  for (const definition of PERMISSIONS) {
    if ((state.draft.permissions[definition.id] ?? "none") !== "none") {
      for (const event of definition.events) selected.add(event);
    }
  }
  state.draft.events = [...selected].sort();
  render();
  toast("Suggested events from the selected permissions.", "info");
}

function exportAnalytics(): void {
  const data = [
    "metric,value",
    "events_received,32840",
    "successful_runs,31982",
    "average_processing_ms,246",
    "failure_rate_percent,0.26"
  ].join("\n");
  const url = URL.createObjectURL(new Blob([data], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "octoforge-analytics-demo.csv";
  link.click();
  URL.revokeObjectURL(url);
}

function handleAction(action: string, element: HTMLElement): void {
  switch (action) {
    case "new-app":
      newApp();
      break;
    case "edit-app":
      editApp(element.dataset.id ?? "");
      break;
    case "import-manifest":
      document.querySelector<HTMLInputElement>("#manifest-import")?.click();
      break;
    case "save-draft":
      saveDraft();
      break;
    case "step-next":
      continueStep();
      break;
    case "step-back":
      goBack();
      break;
    case "export-manifest":
      exportManifest();
      break;
    case "create-on-github":
      createOnGitHub();
      break;
    case "copy-manifest": {
      const text = JSON.stringify(buildManifest(state.draft), null, 2);
      void navigator.clipboard
        .writeText(text)
        .then(() => toast("Manifest JSON copied to clipboard."))
        .catch(() =>
          toast("Clipboard access is unavailable. Use Export Manifest instead.", "error")
        );
      break;
    }
    case "delete-app": {
      const id = element.dataset.id ?? "";
      if (window.confirm("Delete this local app draft? This cannot be undone.")) {
        deleteApp(id);
        render();
        toast("App draft deleted.");
      }
      break;
    }
    case "theme-toggle": {
      setTheme(getTheme() === "light" ? "dark" : "light");
      render();
      break;
    }
    case "account-menu":
      toast(
        "Account switching will be available when workspace authentication is connected.",
        "info"
      );
      break;
    case "upgrade":
      toast("Plan management is not connected in this console build.", "info");
      break;
    case "plugin-docs":
      window.open("https://octoforge.dev/docs/plugin-authoring/", "_blank", "noopener,noreferrer");
      break;
    case "suggest-events":
      suggestEvents();
      break;
    case "replay":
      toast("Replay is a demo action. Connect the dashboard API to requeue this delivery.", "info");
      break;
    case "refresh-deliveries":
      toast("Delivery list refreshed (sample data).", "success");
      break;
    case "new-workflow":
      toast(
        "Workflow creation uses the @octoforge/workflow package. Connect the control-plane API to persist workflows.",
        "info"
      );
      break;
    case "new-schedule": {
      const cron = window.prompt("Enter a five-field UTC cron expression", "0 9 * * 1");
      if (cron === null) return;
      if (cron.trim().split(/\s+/).length !== 5)
        return toast("Cron must contain five fields.", "error");
      toast(`Schedule draft created locally: ${cron.trim()}`, "success");
      break;
    }
    case "schedule-menu":
      toast(
        `Schedule ${element.dataset.id ?? ""}: edit and pause controls require the scheduler API.`,
        "info"
      );
      break;
    case "workflow-menu":
      toast(
        `Workflow ${element.dataset.id ?? ""}: connect the workflow API to manage runs.`,
        "info"
      );
      break;
    case "connect-installation":
      window.open("https://github.com/settings/installations", "_blank", "noopener,noreferrer");
      break;
    case "export-analytics":
      exportAnalytics();
      break;
    case "save-settings":
      toast("Workspace settings are demo-only and were not sent to a server.", "info");
      break;
    case "close-sidebar":
      state.sidebarOpen = false;
      render();
      break;
    case "toggle-sidebar":
      state.sidebarOpen = !state.sidebarOpen;
      render();
      break;
    case "dismiss-toast": {
      const region = document.querySelector("#toast-region");
      if (region) region.innerHTML = "";
      break;
    }
  }
}

root.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const routeLink = target.closest<HTMLElement>("[data-route]");
  if (routeLink) {
    event.preventDefault();
    const path = routeLink.dataset.route ?? "dashboard";
    if (path === "builder") return newApp();
    setRoute((routeMap[path] ?? "dashboard") as RouteKey);
    return;
  }
  const stepButton = target.closest<HTMLElement>("[data-step]");
  if (stepButton) {
    const nextStep = Number(stepButton.dataset.step);
    if (Number.isInteger(nextStep) && nextStep >= 0 && nextStep <= state.step) {
      state.step = nextStep;
      render();
    }
    return;
  }
  const settingsTab = target.closest<HTMLElement>("[data-settings-tab]");
  if (settingsTab) {
    document
      .querySelectorAll("[data-settings-tab]")
      .forEach((tab) => tab.classList.toggle("selected", tab === settingsTab));
    if (settingsTab.dataset.settingsTab !== "general")
      toast(
        `${settingsTab.textContent?.trim()} settings will be available when the workspace API is connected.`,
        "info"
      );
    return;
  }
  const actionButton = target.closest<HTMLElement>("[data-action]");
  if (actionButton) handleAction(actionButton.dataset.action ?? "", actionButton);
});

root.addEventListener("input", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return;
  const field = target.dataset.field;
  if (field) setField(field, target.value);
  if (target.id === "apps-search") {
    const query = target.value.toLocaleLowerCase();
    document.querySelectorAll<HTMLElement>(".app-list-card").forEach((card) => {
      card.hidden = !card.textContent?.toLocaleLowerCase().includes(query);
    });
  }
  if (target.id === "plugin-search") {
    const query = target.value.toLocaleLowerCase();
    document.querySelectorAll<HTMLElement>(".plugin-card").forEach((card) => {
      card.hidden = !card.textContent?.toLocaleLowerCase().includes(query);
    });
  }
});

root.addEventListener("change", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement)) return;
  if (target.dataset.permission) {
    state.draft.permissions[target.dataset.permission] = target.value as PermissionLevel;
    if (target.dataset.permission === "metadata") state.draft.permissions.metadata = "read";
    if (state.step === 4) render();
  }
  if (target.dataset.event && target instanceof HTMLInputElement) {
    const events = new Set(state.draft.events);
    if (target.checked) events.add(target.dataset.event);
    else events.delete(target.dataset.event);
    state.draft.events = [...events].sort();
    const count = document.querySelector<HTMLElement>(".event-toolbar > span");
    if (count) count.textContent = `${state.draft.events.length} events selected`;
  }
  if (target.dataset.scope !== undefined && target instanceof HTMLInputElement) {
    state.draft.installScope = target.value === "any" ? "any" : "selected";
    render();
  }
  if (target.dataset.fieldCheck && target instanceof HTMLInputElement) {
    state.draft.requestUserAuthorization = target.checked;
  }
  if (target instanceof HTMLInputElement && target.id === "manifest-import" && target.files?.[0])
    importManifestFile(target.files[0]);
  if (target instanceof HTMLInputElement && target.id === "logo-upload" && target.files?.[0])
    void loadLogo(target.files[0]);
});

function syncRouteFromLocation(): void {
  const path = window.location.hash.replace(/^#\/?/, "").split("?")[0] ?? "dashboard";
  if (path.startsWith("apps/edit/")) {
    const id = decodeURIComponent(path.slice("apps/edit/".length));
    const saved = getApps().find((item) => item.id === id);
    if (saved) {
      state.draft = structuredClone(saved);
      state.step = 0;
      state.route = "builder";
    } else {
      state.route = "apps";
    }
  } else {
    state.route = routeFromHash();
    if (state.route === "builder" && path === "apps/new" && !state.draft.id) state.step = 0;
  }
  state.sidebarOpen = false;
}

window.addEventListener("hashchange", () => {
  syncRouteFromLocation();
  render();
});

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && state.sidebarOpen) {
    state.sidebarOpen = false;
    render();
  }
  if (event.key === "n" && (event.metaKey || event.ctrlKey) && !isTypingTarget(event.target)) {
    event.preventDefault();
    newApp();
  }
});

function isTypingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  );
}

setTheme(getTheme());
syncRouteFromLocation();
render();

if (!isLocalPersistence()) {
  toast("Browser storage is unavailable. Drafts will be kept only for this session.", "info");
}
