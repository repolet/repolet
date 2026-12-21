export type PermissionLevel = "none" | "read" | "write";
export type InstallScope = "selected" | "any";

export interface AppDraft {
  id: string;
  name: string;
  description: string;
  homepageUrl: string;
  webhookUrl: string;
  callbackUrl: string;
  publicEmail: string;
  logoDataUrl: string;
  permissions: Record<string, PermissionLevel>;
  events: string[];
  installScope: InstallScope;
  requestUserAuthorization: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AppManifest {
  name: string;
  url: string;
  description?: string;
  hook_attributes: { url: string; active: boolean };
  callback_urls?: string[];
  public: boolean;
  default_permissions: Record<string, "read" | "write">;
  default_events: string[];
  request_oauth_on_install?: boolean;
}

export interface SavedApp extends AppDraft {
  status: "Draft" | "Manifest exported";
  source: "console" | "import";
}

export type RouteKey =
  | "dashboard"
  | "apps"
  | "builder"
  | "installations"
  | "plugins"
  | "workflows"
  | "schedules"
  | "deliveries"
  | "replays"
  | "analytics"
  | "settings";

export interface PermissionDefinition {
  id: string;
  label: string;
  description: string;
  category: "Repository" | "Organization" | "Account";
  events: string[];
}
