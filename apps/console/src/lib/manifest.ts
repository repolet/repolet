import type { AppDraft, AppManifest, PermissionLevel } from "./types";

export interface ValidationIssue {
  field: string;
  message: string;
}

export function validateBasicInfo(draft: AppDraft): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!draft.name.trim()) issues.push({ field: "name", message: "Enter an app name." });
  else if (draft.name.trim().length > 34)
    issues.push({ field: "name", message: "GitHub App names must be 34 characters or fewer." });
  if (!draft.description.trim())
    issues.push({ field: "description", message: "Enter a short description." });
  else if (draft.description.length > 512)
    issues.push({ field: "description", message: "Descriptions must be 512 characters or fewer." });

  for (const [field, value, required] of [
    ["homepageUrl", draft.homepageUrl, true],
    ["webhookUrl", draft.webhookUrl, true],
    ["callbackUrl", draft.callbackUrl, false]
  ] as const) {
    if (!value.trim()) {
      if (required) issues.push({ field, message: "This URL is required." });
      continue;
    }
    try {
      const url = new URL(value);
      if (url.protocol !== "https:") issues.push({ field, message: "Use an HTTPS URL." });
      if (url.username || url.password)
        issues.push({ field, message: "Credentials are not allowed in URLs." });
    } catch {
      issues.push({ field, message: "Enter a valid URL." });
    }
  }
  if (draft.publicEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.publicEmail.trim())) {
    issues.push({ field: "publicEmail", message: "Enter a valid public email address." });
  }
  return issues;
}

export function validateStep(draft: AppDraft, step: number): ValidationIssue[] {
  if (step === 0) return validateBasicInfo(draft);
  if (
    step === 1 &&
    !Object.entries(draft.permissions).some(
      ([permission, level]) => permission !== "metadata" && level !== "none"
    )
  ) {
    return [{ field: "permissions", message: "Select at least one permission." }];
  }
  if (step === 2 && draft.events.length === 0) {
    return [{ field: "events", message: "Select at least one webhook event." }];
  }
  return [];
}

export function buildManifest(draft: AppDraft): AppManifest {
  const defaultPermissions: Record<string, "read" | "write"> = {};
  for (const [key, level] of Object.entries(draft.permissions)) {
    // GitHub grants repository metadata read access automatically; it is not a configurable manifest permission.
    if (key !== "metadata" && (level === "read" || level === "write"))
      defaultPermissions[key] = level;
  }

  return {
    name: draft.name.trim(),
    url: draft.homepageUrl.trim(),
    description: draft.description.trim(),
    hook_attributes: { url: draft.webhookUrl.trim(), active: true },
    ...(draft.callbackUrl.trim() ? { callback_urls: [draft.callbackUrl.trim()] } : {}),
    public: draft.installScope === "any",
    default_permissions: defaultPermissions,
    default_events: [...new Set(draft.events)].sort(),
    ...(draft.requestUserAuthorization ? { request_oauth_on_install: true } : {})
  };
}

export function draftFromManifest(input: unknown): AppDraft {
  if (input === null || typeof input !== "object" || Array.isArray(input))
    throw new TypeError("Manifest must be a JSON object.");
  const value = input as Record<string, unknown>;
  const hook = value["hook_attributes"];
  if (hook === null || typeof hook !== "object" || Array.isArray(hook))
    throw new TypeError("Manifest hook_attributes is required.");
  const hookUrl = (hook as Record<string, unknown>)["url"];
  if (
    typeof value["name"] !== "string" ||
    typeof value["url"] !== "string" ||
    typeof hookUrl !== "string"
  ) {
    throw new TypeError("Manifest must include name, url and hook_attributes.url.");
  }
  const permissionsRaw = value["default_permissions"];
  const permissions: Record<string, PermissionLevel> = { metadata: "read" };
  if (permissionsRaw !== undefined) {
    if (
      permissionsRaw === null ||
      typeof permissionsRaw !== "object" ||
      Array.isArray(permissionsRaw)
    )
      throw new TypeError("default_permissions must be an object.");
    for (const [key, level] of Object.entries(permissionsRaw)) {
      if (level !== "read" && level !== "write")
        throw new TypeError(`Unsupported permission level for ${key}.`);
      permissions[key] = level;
    }
  }
  const eventsRaw = value["default_events"] ?? [];
  if (!Array.isArray(eventsRaw) || !eventsRaw.every((event) => typeof event === "string"))
    throw new TypeError("default_events must be an array of event names.");
  const callbacksRaw = value["callback_urls"] ?? [];
  if (!Array.isArray(callbacksRaw) || !callbacksRaw.every((url) => typeof url === "string"))
    throw new TypeError("callback_urls must be an array of URLs.");
  return {
    id: "",
    name: value["name"],
    description: typeof value["description"] === "string" ? value["description"] : "",
    homepageUrl: value["url"],
    webhookUrl: hookUrl,
    callbackUrl: callbacksRaw[0] ?? "",
    publicEmail: "",
    logoDataUrl: "",
    permissions,
    events: [...new Set(eventsRaw as string[])],
    installScope: value["public"] === true ? "any" : "selected",
    requestUserAuthorization: value["request_oauth_on_install"] === true,
    createdAt: "",
    updatedAt: ""
  };
}

export function downloadManifest(
  manifest: AppManifest,
  filename = "octoforge-github-app-manifest.json"
): void {
  const blob = new Blob([`${JSON.stringify(manifest, null, 2)}\n`], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function postManifestToGitHub(manifest: AppManifest, organization = ""): void {
  const action = organization.trim()
    ? `https://github.com/organizations/${encodeURIComponent(organization.trim())}/settings/apps/new`
    : "https://github.com/settings/apps/new";
  const form = document.createElement("form");
  form.method = "post";
  form.action = action;
  form.target = "_blank";
  const input = document.createElement("input");
  input.type = "hidden";
  input.name = "manifest";
  input.value = JSON.stringify(manifest);
  form.append(input);
  document.body.append(form);
  form.submit();
  form.remove();
}
