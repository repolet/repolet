import { EVENT_GROUPS, NAV_SECTIONS, PERMISSIONS, icon } from "./lib/catalog";
import { buildManifest } from "./lib/manifest";
import { getApps } from "./lib/store";
import { ACTIVITY, DELIVERIES, INSTALLATIONS, PLUGINS, SCHEDULES, WORKFLOWS } from "./lib/seed";
import type { AppDraft, RouteKey } from "./lib/types";

export interface RenderState {
  route: RouteKey;
  step: number;
  draft: AppDraft;
  sidebarOpen: boolean;
  search: string;
}

const esc = (value: unknown): string =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      })[character] ?? character
  );
const steps = ["Basic Info", "Permissions", "Events", "Installations", "Review"];

function brandMark(): string {
  return `<img class="brand-mark" src="/robot.svg" alt="" width="34" height="34"><span>Octo<span class="brand-accent">Forge</span></span>`;
}

function renderSidebar(route: RouteKey, open: boolean): string {
  return `<aside class="sidebar ${open ? "sidebar-open" : ""}" id="sidebar">
    <a class="brand" href="#dashboard" data-route="dashboard">${brandMark()}</a>
    <nav class="side-nav" aria-label="Main navigation">
      ${NAV_SECTIONS.map(
        (section) =>
          `<div class="nav-section"><div class="nav-section-label">${section.label}</div>${section.items
            .map((item) => {
              if ("external" in item && item.external) {
                const target =
                  item.id === "docs"
                    ? "https://octoforge.dev/docs/"
                    : item.id === "examples"
                      ? "https://octoforge.dev/guides/"
                      : item.id === "marketplace"
                        ? "https://octoforge.dev/apps/"
                        : "https://octoforge.dev/community/";
                return `<a class="nav-item" href="${target}" target="_blank" rel="noreferrer"><span class="nav-icon">${icon(item.icon)}</span><span>${item.label}</span>${icon("external", 13, "nav-external")}</a>`;
              }
              const id = item.id as RouteKey;
              return `<a class="nav-item ${route === id || (route === "builder" && id === "apps") ? "active" : ""}" href="#${id === "builder" ? "apps" : id}" data-route="${id}"><span class="nav-icon">${icon(item.icon)}</span><span>${item.label}</span></a>`;
            })
            .join("")}</div>`
      ).join("")}
    </nav>
    <div class="sidebar-upgrade"><div class="upgrade-icon">✦</div><strong>Upgrade to Pro</strong><p>Unlock advanced features like multi-tenant apps, audit logs, and priority support.</p><button class="upgrade-button" data-action="upgrade">View Plans</button></div>
    <div class="sidebar-foot"><span class="sidebar-status"></span> All systems operational <span class="sidebar-version">v1.2.0</span></div>
  </aside>`;
}

function renderTopbar(route: RouteKey): string {
  const labels: Record<RouteKey, string> = {
    dashboard: "Dashboard",
    apps: "GitHub Apps",
    builder: "New GitHub App",
    installations: "Installations",
    plugins: "Plugins",
    workflows: "Workflows",
    schedules: "Schedules",
    deliveries: "Deliveries",
    replays: "Replays",
    analytics: "Analytics",
    settings: "Settings"
  };
  const parent =
    route === "builder"
      ? `<a href="#apps" data-route="apps">Apps</a><span class="crumb-chevron">${icon("chevron", 13)}</span>`
      : "";
  return `<header class="topbar"><div class="topbar-left"><button class="mobile-menu-button" data-action="toggle-sidebar" aria-label="Toggle navigation">${icon("menu", 20)}</button><div class="breadcrumbs">${parent}<span>${labels[route]}</span></div></div><div class="topbar-actions"><a class="top-docs" href="https://octoforge.dev/docs/" target="_blank" rel="noreferrer">Docs ${icon("external", 13)}</a><span class="top-divider"></span><button class="icon-button" aria-label="Toggle theme" data-action="theme-toggle">${icon(document.documentElement.dataset.theme === "dark" ? "sun" : "moon", 17)}</button><button class="account-button" data-action="account-menu"><span class="account-avatar">A</span><span>Acme Inc.</span>${icon("chevron", 13)}</button></div></header>`;
}

function pageHeading(eyebrow: string, title: string, description: string, actions = ""): string {
  return `<div class="page-heading"><div><div class="eyebrow">${eyebrow}</div><h1>${title}</h1><p>${description}</p></div><div class="heading-actions">${actions}</div></div>`;
}

function statCard(
  label: string,
  value: string,
  note: string,
  iconName: string,
  tone: string,
  trend = ""
): string {
  return `<article class="stat-card"><div class="stat-top"><span>${label}</span><span class="stat-icon ${tone}">${icon(iconName, 18)}</span></div><div class="stat-value">${value}</div><div class="stat-note">${trend ? `<span class="trend-up">${trend}</span>` : ""}${note}</div></article>`;
}

function statusPill(status: string): string {
  const tone =
    status.toLowerCase().includes("active") || status === "Completed" || status === "Enabled"
      ? "success"
      : status === "Retrying" || status === "Draft" || status === "Paused" || status === "Suspended"
        ? "warning"
        : status === "Dead letter" || status === "Failed"
          ? "danger"
          : "neutral";
  return `<span class="status-pill ${tone}"><i></i>${esc(status)}</span>`;
}

function renderDashboard(): string {
  const apps = getApps();
  return `<div class="page-content">
    ${pageHeading("WORKSPACE OVERVIEW", "Good morning, Acme Inc.", "Here's what's happening across your GitHub Apps today.", `<button class="button button-primary" data-action="new-app">${icon("plus", 16)} Create GitHub App</button>`)}
    <div class="stat-grid">
      ${statCard("Total GitHub Apps", String(apps.length), "Saved in this browser", "github", "blue", "")}
      ${statCard("Active installations", "27", "Across 3 organizations", "building", "purple", "+12.5%")}
      ${statCard("Webhook deliveries", "1,248", "Last 24 hours", "inbox", "mint", "+8.2%")}
      ${statCard("Success rate", "99.8%", "Delivery acknowledgements", "shield", "orange", "+0.4%")}
    </div>
    <div class="dashboard-grid">
      <section class="panel activity-panel"><div class="panel-heading"><div><h2>Recent activity</h2><p>Latest events from your workspace</p></div><a href="#deliveries" data-route="deliveries" class="subtle-link">View deliveries ${icon("arrow", 14)}</a></div><div class="activity-list">${ACTIVITY.map((entry) => `<div class="activity-row"><span class="activity-icon tone-${entry.color}">${icon(entry.icon === "alert" ? "shield" : entry.icon, 17)}</span><div class="activity-body"><strong>${entry.title}</strong><span>${entry.detail}</span></div><time>${entry.time}</time></div>`).join("")}</div></section>
      <section class="panel health-panel"><div class="panel-heading"><div><h2>System health</h2><p>Runtime status</p></div>${statusPill("Operational")}</div><div class="health-score"><div class="health-ring"><strong>99.8<small>%</small></strong></div><div><strong>All systems healthy</strong><span>Processing normally</span></div></div><div class="health-metrics"><div><span>Webhook ingress</span><b><i class="tiny-dot green"></i> Operational</b></div><div><span>Queue workers</span><b><i class="tiny-dot green"></i> 4 workers online</b></div><div><span>PostgreSQL</span><b><i class="tiny-dot green"></i> Connected</b></div><div><span>Scheduler</span><b><i class="tiny-dot green"></i> Running</b></div></div></section>
    </div>
    <div class="dashboard-grid dashboard-grid-bottom"><section class="panel"><div class="panel-heading"><div><h2>Delivery volume</h2><p>Webhook deliveries over the last 7 days</p></div><span class="select-like">Last 7 days ${icon("chevron", 13)}</span></div><div class="chart-wrap"><div class="chart-y"><span>1.5k</span><span>1.0k</span><span>500</span><span>0</span></div><div class="bar-chart">${[62, 48, 79, 68, 92, 73, 86].map((height, index) => `<div class="bar-group"><div class="bar-value">${[920, 714, 1178, 1012, 1380, 1088, 1289][index]}</div><div class="bar" style="height:${height}%"></div><span>${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][index]}</span></div>`).join("")}</div></div></section><section class="panel quick-panel"><div class="panel-heading"><div><h2>Quick actions</h2><p>Common workspace tasks</p></div></div><a href="#apps" data-route="apps" class="quick-action"><span class="quick-icon blue">${icon("github")}</span><span><b>Manage GitHub Apps</b><small>Configure permissions and events</small></span>${icon("chevron", 15)}</a><a href="#plugins" data-route="plugins" class="quick-action"><span class="quick-icon purple">${icon("puzzle")}</span><span><b>Explore plugins</b><small>Extend your automation</small></span>${icon("chevron", 15)}</a><a href="#schedules" data-route="schedules" class="quick-action"><span class="quick-icon orange">${icon("clock")}</span><span><b>Create a schedule</b><small>Automate recurring work</small></span>${icon("chevron", 15)}</a></section></div>
    <div class="demo-notice">${icon("info", 15)} <span>Demo workspace — metrics and operational activity are sample data. App drafts are saved locally in this browser.</span></div>
  </div>`;
}

function renderApps(): string {
  const apps = getApps();
  return `<div class="page-content">${pageHeading("APP MANAGEMENT", "GitHub Apps", "Create, configure, and manage the apps connected to your OctoForge workspace.", `<button class="button button-secondary" data-action="import-manifest">${icon("upload", 15)} Import Manifest</button><button class="button button-primary" data-action="new-app">${icon("plus", 15)} New GitHub App</button>`)}
    <div class="filter-toolbar"><div class="search-box">${icon("search", 16)}<input aria-label="Search apps" id="apps-search" placeholder="Search apps by name…"></div><div class="filter-right"><span>${apps.length} saved apps</span><button class="filter-button">All statuses ${icon("chevron", 13)}</button></div></div>
    ${apps.length ? `<div class="app-list">${apps.map((app) => `<article class="app-list-card"><div class="list-app-logo">${app.logoDataUrl ? `<img src="${esc(app.logoDataUrl)}" alt="">` : `<img src="/robot.svg" alt="">`}</div><div class="list-app-info"><div class="list-title-row"><h3>${esc(app.name)}</h3>${statusPill(app.status)}</div><p>${esc(app.description)}</p><div class="list-meta"><span>${esc(app.homepageUrl)}</span><span>·</span><span>${app.events.length} events</span><span>·</span><span>${Object.values(app.permissions).filter((level) => level !== "none").length} permissions</span></div></div><div class="list-app-actions"><button class="icon-button" data-action="edit-app" data-id="${esc(app.id)}" aria-label="Edit ${esc(app.name)}">${icon("file", 16)}</button><button class="icon-button danger-hover" data-action="delete-app" data-id="${esc(app.id)}" aria-label="Delete ${esc(app.name)}">${icon("close", 16)}</button></div></article>`).join("")}</div>` : `<div class="empty-state"><div class="empty-icon">${icon("github", 26)}</div><h3>No GitHub Apps yet</h3><p>Create your first GitHub App to start automating repositories with OctoForge.</p><button class="button button-primary" data-action="new-app">${icon("plus", 15)} Create your first app</button></div>`}
    <div class="demo-notice">${icon("info", 15)} <span>These are local workspace drafts. To register an app, export its manifest and complete the GitHub registration flow.</span></div></div>`;
}

function renderBuilder(state: RenderState): string {
  const d = state.draft;
  const manifest = buildManifest(d);
  const previewLogo = d.logoDataUrl
    ? `<img src="${esc(d.logoDataUrl)}" alt="App logo preview">`
    : `<img src="/robot.svg" alt="OctoForge robot">`;
  let form = "";
  if (state.step === 0) {
    form = `<div class="form-section"><div class="form-section-title"><h2>Basic Information</h2><p>Tell GitHub what your app does and where to find it.</p></div>
      <div class="field"><label for="app-name">App Name <span class="required">*</span></label><input id="app-name" name="name" data-field="name" maxlength="34" required value="${esc(d.name)}" placeholder="e.g. Acme Release Bot"><small>This is the name of your GitHub App. Maximum 34 characters.</small><span class="field-error" data-error="name"></span></div>
      <div class="field"><label for="app-description">Description <span class="required">*</span></label><textarea id="app-description" name="description" data-field="description" maxlength="512" rows="3" required placeholder="Briefly describe what your app automates.">${esc(d.description)}</textarea><small>Shown to users when they install your app. Keep it short and clear.</small><span class="field-error" data-error="description"></span></div>
      <div class="field-grid"><div class="field"><label for="homepage-url">Homepage URL <span class="required">*</span></label><input id="homepage-url" type="url" data-field="homepageUrl" value="${esc(d.homepageUrl)}" placeholder="https://example.com"><small>Public website or repository URL.</small><span class="field-error" data-error="homepageUrl"></span></div><div class="field"><label for="webhook-url">Webhook URL <span class="required">*</span></label><input id="webhook-url" type="url" data-field="webhookUrl" value="${esc(d.webhookUrl)}" placeholder="https://api.example.com/webhooks/github"><small>Must use HTTPS. Receives GitHub events.</small><span class="field-error" data-error="webhookUrl"></span></div></div>
      <div class="field"><label for="callback-url">User authorization callback URL</label><input id="callback-url" type="url" data-field="callbackUrl" value="${esc(d.callbackUrl)}" placeholder="https://example.com/auth/callback"><small>Optional. Used when your app requests user-to-server authorization.</small><span class="field-error" data-error="callbackUrl"></span></div>
      <div class="form-divider"></div><div class="form-section-title"><h2>Identifying Information</h2><p>Help users recognize and contact your app.</p></div>
      <div class="field-grid align-end"><div class="field"><label for="public-email">Public Email</label><div class="input-with-icon">${icon("mail", 15)}<input id="public-email" type="email" data-field="publicEmail" value="${esc(d.publicEmail)}" placeholder="support@example.com"></div><small>Set this contact email in GitHub App settings after registration; it is not included in the manifest.</small><span class="field-error" data-error="publicEmail"></span></div><div class="field"><label>App Logo</label><label class="upload-box" for="logo-upload">${d.logoDataUrl ? `<img src="${esc(d.logoDataUrl)}" alt="Uploaded app logo">` : icon("upload", 22)}<span><b>${d.logoDataUrl ? "Change logo" : "Upload PNG or JPG"}</b><small>Square image · 512 × 512 recommended · 1 MB max</small></span></label><input id="logo-upload" type="file" accept="image/png,image/jpeg" hidden><small class="field-hint">Logo is preview-only in this browser until you upload it in GitHub settings.</small></div></div>
    </div>`;
  } else if (state.step === 1) {
    form = `<div class="form-section"><div class="form-section-title"><h2>Repository & Organization Permissions</h2><p>Grant only the access your app needs. GitHub always provides read-only repository metadata.</p></div><div class="permission-legend"><span><i class="legend-none"></i>No access</span><span><i class="legend-read"></i>Read-only</span><span><i class="legend-write"></i>Read & write</span></div>${[
      "Repository",
      "Organization",
      "Account"
    ]
      .map(
        (category) =>
          `<div class="permission-group"><div class="permission-category">${category} permissions</div>${PERMISSIONS.filter(
            (permission) => permission.category === category
          )
            .map(
              (permission) =>
                `<div class="permission-row"><div class="permission-copy"><strong>${permission.label}</strong><small>${permission.description}</small></div><select class="permission-select" data-permission="${permission.id}" aria-label="${permission.label} permission" ${permission.id === "metadata" ? "disabled" : ""}><option value="none" ${!d.permissions[permission.id] || d.permissions[permission.id] === "none" ? "selected" : ""}>No access</option><option value="read" ${d.permissions[permission.id] === "read" ? "selected" : ""}>Read-only</option><option value="write" ${d.permissions[permission.id] === "write" ? "selected" : ""}>Read & write</option></select></div>`
            )
            .join("")}</div>`
      )
      .join(
        ""
      )}<div class="info-callout">${icon("shield", 17)}<span><b>Least-privilege permissions</b><small>OctoForge recommends starting with the smallest permission set and adding access only when a feature requires it.</small></span></div></div>`;
  } else if (state.step === 2) {
    form = `<div class="form-section"><div class="form-section-title"><h2>Subscribe to Webhook Events</h2><p>Choose the events your GitHub App should receive. You can update these subscriptions later in GitHub settings.</p></div><div class="event-toolbar"><span>${d.events.length} events selected</span><button class="text-button" data-action="suggest-events">Suggest from permissions</button></div>${EVENT_GROUPS.map((group) => `<div class="event-group"><div class="event-group-title">${group.title}</div><div class="event-grid">${group.items.map((event) => `<label class="event-option"><input type="checkbox" data-event="${event}" ${d.events.includes(event) ? "checked" : ""}><span class="fake-check">${icon("check", 12)}</span><span>${event}</span></label>`).join("")}</div></div>`).join("")}<div class="info-callout">${icon("info", 17)}<span><b>Permission-aware subscriptions</b><small>Some events require specific permissions. Review GitHub's event and permission requirements before registering your app.</small></span></div></div>`;
  } else if (state.step === 3) {
    form = `<div class="form-section"><div class="form-section-title"><h2>Installation Options</h2><p>Choose who can install your GitHub App and whether it requests user authorization.</p></div><div class="radio-card-stack"><label class="radio-card ${d.installScope === "selected" ? "selected" : ""}"><input type="radio" name="installScope" value="selected" data-scope ${d.installScope === "selected" ? "checked" : ""}><span class="radio-dot"></span><span class="radio-content"><strong>Only on this account</strong><small>Keep the app private. It can be installed only by the account that owns it.</small></span><span class="scope-badge private">Private</span></label><label class="radio-card ${d.installScope === "any" ? "selected" : ""}"><input type="radio" name="installScope" value="any" data-scope ${d.installScope === "any" ? "checked" : ""}><span class="radio-dot"></span><span class="radio-content"><strong>Any account</strong><small>Allow other users and organizations to install your app. Public apps can be shared.</small></span><span class="scope-badge public">Public</span></label></div><div class="form-divider"></div><div class="toggle-row"><div><strong>Request user authorization during installation</strong><small>Ask users to authorize access to their personal account data when installing the app.</small></div><label class="switch"><input type="checkbox" data-field-check="requestUserAuthorization" ${d.requestUserAuthorization ? "checked" : ""}><span></span></label></div><div class="info-callout">${icon("shield", 17)}<span><b>You can change visibility later</b><small>GitHub App visibility and installation access can be updated after registration, subject to GitHub's rules.</small></span></div></div>`;
  } else {
    form = `<div class="form-section"><div class="form-section-title"><h2>Review Your GitHub App</h2><p>Check the registration details and export a GitHub App manifest.</p></div><div class="review-summary"><div><span>App name</span><b>${esc(d.name || "Untitled app")}</b></div><div><span>Homepage</span><b>${esc(d.homepageUrl || "Not set")}</b></div><div><span>Webhook endpoint</span><b>${esc(d.webhookUrl || "Not set")}</b></div><div><span>Visibility</span><b>${d.installScope === "any" ? "Any account · Public" : "This account · Private"}</b></div><div><span>Permissions</span><b>${Object.entries(manifest.default_permissions).filter(([key]) => key !== "metadata").length} configured · Metadata read</b></div><div><span>Webhook events</span><b>${manifest.default_events.length} selected</b></div></div><div class="review-code-heading"><div><strong>GitHub App Manifest</strong><small>JSON · Ready to export</small></div><button class="text-button" data-action="copy-manifest">${icon("file", 14)} Copy JSON</button></div><pre class="manifest-preview"><code>${esc(JSON.stringify(manifest, null, 2))}</code></pre><div class="info-callout warning-callout">${icon("shield", 17)}<span><b>Keep generated credentials secure</b><small>GitHub creates the App ID, webhook secret and private key during registration. This console does not receive or store those secrets. Complete credential exchange and storage in your own authenticated server-side integration.</small></span></div></div>`;
  }

  return `<div class="page-content builder-page">
    <div class="builder-heading"><div class="builder-title"><img src="/robot.svg" alt="" width="54" height="54"><div><div class="eyebrow">APP BUILDER</div><h1>Create GitHub App</h1><p>Build and configure your GitHub App in minutes.</p></div></div><div class="builder-tools"><button class="button button-secondary" data-action="import-manifest">${icon("upload", 15)} Import Manifest</button><button class="button button-primary" data-action="step-next">${state.step === 4 ? "Save & Continue" : "Save & Continue"} ${icon("arrow", 16)}</button></div></div>
    <div class="stepper">${steps.map((step, index) => `<button class="step-item ${index === state.step ? "current" : ""} ${index < state.step ? "complete" : ""}" data-step="${index}" ${index > state.step ? "disabled" : ""}><span class="step-number">${index < state.step ? icon("check", 14) : index + 1}</span><span>${step}</span></button>${index < steps.length - 1 ? `<span class="step-line ${index < state.step ? "done" : ""}"></span>` : ""}`).join("")}</div>
    <div class="builder-layout"><section class="builder-card" aria-live="polite">${form}<div class="builder-footer"><button class="button button-quiet" data-action="step-back" ${state.step === 0 ? "disabled" : ""}>${icon("chevron", 15, "rotate-180")} Back</button><div class="footer-actions"><button class="button button-secondary" data-action="save-draft">Save Draft</button>${state.step === 4 ? `<button class="button button-secondary" data-action="create-on-github">${icon("github", 15)} Create on GitHub</button><button class="button button-primary" data-action="export-manifest">${icon("download", 15)} Export Manifest</button>` : `<button class="button button-primary" data-action="step-next">Continue ${icon("arrow", 15)}</button>`}</div></div></section>
      <aside class="builder-aside"><div class="preview-card"><h2>App Preview</h2><div class="app-preview-logo">${previewLogo}</div><h3 data-preview-name>${esc(d.name || "Your GitHub App")}</h3><p data-preview-description>${esc(d.description || "Your app description will appear here.")}</p><a data-preview-homepage href="${esc(d.homepageUrl || "#")}" target="_blank" rel="noreferrer">${esc(d.homepageUrl || "Homepage URL")} ${icon("external", 13)}</a><div class="preview-divider"></div><h3 class="next-heading">What happens next?</h3><div class="next-list"><div class="next-item"><span class="next-icon blue">${icon("shield", 17)}</span><span><b>GitHub creates your app</b><small>Review the configuration and register it in your account.</small></span></div><div class="next-item"><span class="next-icon green">${icon("check", 17)}</span><span><b>You'll get an App ID</b><small>Use the ID to authenticate your app.</small></span></div><div class="next-item"><span class="next-icon orange">${icon("key", 17)}</span><span><b>Generate a private key</b><small>Store it in your server's secret manager.</small></span></div><div class="next-item"><span class="next-icon violet">${icon("building", 17)}</span><span><b>Install on repositories</b><small>Choose where your app can operate.</small></span></div></div></div><div class="security-card"><div class="security-icon">${icon("shield", 21)}</div><div><b>Security best practices</b><p>OctoForge never needs your private key in the browser. Keep credentials on your server and use least-privilege permissions.</p><a href="https://octoforge.dev/docs/security/" target="_blank" rel="noreferrer">Read security guide ${icon("external", 12)}</a></div></div></aside>
    </div>
  </div>`;
}

function renderInstallations(): string {
  return `<div class="page-content">${pageHeading("CONNECTED ACCOUNTS", "Installations", "Manage the organizations and accounts where your GitHub Apps are installed.", `<button class="button button-primary" data-action="connect-installation">${icon("plus", 15)} Add installation</button>`)}<div class="stat-grid compact-stats">${statCard("Total installations", "3", "Across your workspace", "building", "blue")}${statCard("Connected repositories", "29", "With app access", "github", "purple")}${statCard("Active installations", "2", "1 suspended", "check", "mint")}</div><div class="panel table-panel"><div class="panel-heading"><div><h2>Connected accounts</h2><p>Installation access and repository scope</p></div><div class="search-box small-search">${icon("search", 15)}<input placeholder="Filter accounts…" aria-label="Filter accounts"></div></div><div class="table-scroll"><table><thead><tr><th>ACCOUNT</th><th>TYPE</th><th>REPOSITORIES</th><th>APPS</th><th>STATUS</th><th></th></tr></thead><tbody>${INSTALLATIONS.map((item) => `<tr><td><div class="account-cell"><span class="org-avatar">${item.avatar}</span><b>${item.owner}</b></div></td><td>${item.type}</td><td>${item.repositories}</td><td>${item.apps}</td><td>${statusPill(item.status)}</td><td><button class="icon-button">${icon("more", 16)}</button></td></tr>`).join("")}</tbody></table></div></div><div class="demo-notice">${icon("info", 15)} <span>Installation records shown here are sample data. Connect the GitHub App installation callback to load live accounts.</span></div></div>`;
}

function renderPlugins(): string {
  return `<div class="page-content">${pageHeading("EXTEND YOUR WORKSPACE", "Plugins", "Install reusable automations and manage the plugins registered with your GitHub Apps.", `<button class="button button-secondary" data-action="plugin-docs">${icon("book", 15)} Build a plugin</button>`)}<div class="plugin-filter-row"><div class="search-box">${icon("search", 16)}<input placeholder="Search plugins…" aria-label="Search plugins" id="plugin-search"></div><div class="filter-chips"><button class="filter-chip active">All</button><button class="filter-chip">Official</button><button class="filter-chip">Community</button></div></div><div class="plugin-grid">${PLUGINS.map((plugin) => `<article class="plugin-card"><div class="plugin-card-top"><span class="plugin-symbol ${plugin.color}">${plugin.icon}</span>${statusPill(plugin.enabled ? "Enabled" : "Available")}</div><div class="plugin-category">${plugin.category} · v${plugin.version}</div><h3>${plugin.name}</h3><p>${plugin.description}</p><div class="plugin-package">${plugin.package}</div><div class="plugin-card-footer"><span>${plugin.installs} installs</span><label class="switch"><input type="checkbox" data-plugin="${plugin.id}" ${plugin.enabled ? "checked" : ""}><span></span></label></div></article>`).join("")}</div><div class="marketplace-banner"><div><span class="eyebrow">PLUGIN MARKETPLACE</span><h3>Build once. Automate everywhere.</h3><p>Publish a reusable plugin with a typed manifest and explicit permission requirements.</p></div><button class="button button-secondary" data-action="plugin-docs">Read plugin guide ${icon("arrow", 14)}</button></div><div class="demo-notice">${icon("info", 15)} <span>Plugin cards are catalogue examples. Registry signature verification is provided by the OctoForge marketplace package; plugin execution remains trusted in-process code.</span></div></div>`;
}

function renderWorkflows(): string {
  return `<div class="page-content">${pageHeading("AUTOMATION ENGINE", "Workflows", "Compose event-driven actions into repeatable, observable automation.", `<button class="button button-primary" data-action="new-workflow">${icon("plus", 15)} New workflow</button>`)}<div class="stat-grid compact-stats">${statCard("Active workflows", "2", "1 paused", "workflow", "blue")}${statCard("Runs this month", "484", "Across all workflows", "bolt", "purple", "+14%")}${statCard("Success rate", "98.6%", "Last 30 days", "chart", "mint")}</div><div class="workflow-list">${WORKFLOWS.map((workflow) => `<article class="workflow-card"><div class="workflow-visual">${icon("workflow", 22)}</div><div class="workflow-copy"><div class="workflow-title"><h3>${workflow.name}</h3>${statusPill(workflow.status)}</div><p>${workflow.description}</p><div class="workflow-meta"><span>${icon("bolt", 12)} ${workflow.trigger}</span><span>${icon("chart", 12)} ${workflow.runs} runs</span><span>Updated ${workflow.updated}</span></div></div><button class="icon-button" data-action="workflow-menu" data-id="${workflow.id}" aria-label="Workflow options">${icon("more", 17)}</button></article>`).join("")}</div><div class="info-banner">${icon("info", 16)} Workflows use explicit action adapters. For multi-instance deployments, configure a durable execution store.</div></div>`;
}

function renderSchedules(): string {
  return `<div class="page-content">${pageHeading("AUTOMATION CALENDAR", "Schedules", "Run recurring automation using UTC cron expressions and distributed PostgreSQL leases.", `<button class="button button-primary" data-action="new-schedule">${icon("plus", 15)} New schedule</button>`)}<div class="stat-grid compact-stats">${statCard("Active schedules", "2", "Across this workspace", "clock", "blue")}${statCard("Runs this week", "38", "Scheduled triggers", "bolt", "purple")}${statCard("Next run", "09:00", "Weekly release digest · UTC", "calendar", "mint")}</div><div class="panel table-panel"><div class="panel-heading"><div><h2>Scheduled jobs</h2><p>All times shown in UTC</p></div><span class="tag tag-neutral">PostgreSQL scheduler</span></div><div class="table-scroll"><table><thead><tr><th>SCHEDULE</th><th>CRON</th><th>NEXT RUN</th><th>TIMEZONE</th><th>STATUS</th><th></th></tr></thead><tbody>${SCHEDULES.map((schedule) => `<tr><td><b>${schedule.name}</b><small class="table-sub">${schedule.id}</small></td><td><code class="cron-code">${schedule.cron}</code></td><td>${schedule.next}</td><td>${schedule.timezone}</td><td>${statusPill(schedule.status)}</td><td><button class="icon-button" data-action="schedule-menu" data-id="${schedule.id}">${icon("more", 16)}</button></td></tr>`).join("")}</tbody></table></div></div><div class="info-banner">${icon("clock", 16)} Cron supports five fields, ranges, lists and steps. v1.2 schedules use UTC only; named time zones and DST rules are not supported.</div></div>`;
}

function renderDeliveries(): string {
  return `<div class="page-content">${pageHeading("EVENT PIPELINE", "Deliveries", "Inspect incoming GitHub webhook deliveries and their processing status.", `<button class="button button-secondary" data-action="refresh-deliveries">${icon("replay", 15)} Refresh</button>`)}<div class="stat-grid compact-stats">${statCard("Received today", "1,248", "All webhook events", "inbox", "blue", "+8.2%")}${statCard("Completed", "1,221", "Successfully acknowledged", "check", "mint")}${statCard("Retrying", "22", "Waiting for next attempt", "clock", "orange")}${statCard("Dead letter", "5", "Require attention", "shield", "purple")}</div><div class="panel table-panel"><div class="panel-heading"><div><h2>Recent deliveries</h2><p>Latest webhook processing attempts</p></div><div class="filter-right"><span>Last 24 hours</span><button class="filter-button">All statuses ${icon("chevron", 13)}</button></div></div><div class="table-scroll"><table><thead><tr><th>DELIVERY ID</th><th>EVENT</th><th>REPOSITORY</th><th>STATUS</th><th>ATTEMPTS</th><th>RECEIVED</th><th>DURATION</th></tr></thead><tbody>${DELIVERIES.map((delivery) => `<tr><td><code>${delivery.id}</code></td><td><span class="event-code">${delivery.event}</span></td><td>${delivery.repo}</td><td>${statusPill(delivery.status)}</td><td>${delivery.attempts}</td><td>${delivery.time}</td><td>${delivery.duration}</td></tr>`).join("")}</tbody></table></div></div><div class="demo-notice">${icon("info", 15)} <span>Sample delivery data. Connect the dashboard package to a queue adapter to inspect live delivery metadata.</span></div></div>`;
}

function renderReplays(): string {
  const dead = DELIVERIES.filter((item) => item.status === "Dead letter");
  return `<div class="page-content">${pageHeading("RECOVERY CENTER", "Webhook Replays", "Recover dead-letter deliveries after fixing the underlying handler or configuration issue.", `<button class="button button-secondary" data-action="refresh-deliveries">${icon("replay", 15)} Refresh queue</button>`)}<div class="replay-info"><div class="replay-info-icon">${icon("shield", 21)}</div><div><b>Safe replay controls</b><p>Replays enqueue an existing dead-letter delivery. Processing is at-least-once, so handlers should use idempotency keys for external side effects.</p></div></div><div class="panel table-panel"><div class="panel-heading"><div><h2>Dead-letter deliveries</h2><p>${dead.length} items need attention</p></div>${statusPill("Requires attention")}</div><div class="table-scroll"><table><thead><tr><th>DELIVERY</th><th>EVENT</th><th>REPOSITORY</th><th>ATTEMPTS</th><th>LAST RECEIVED</th><th>ACTION</th></tr></thead><tbody>${dead.length ? dead.map((delivery) => `<tr><td><code>${delivery.id}</code></td><td>${delivery.event}</td><td>${delivery.repo}</td><td>${delivery.attempts} / 5</td><td>${delivery.time}</td><td><button class="button button-small button-secondary" data-action="replay" data-id="${delivery.id}">${icon("replay", 13)} Replay</button></td></tr>`).join("") : `<tr><td colspan="6" class="table-empty">No dead-letter deliveries.</td></tr>`}</tbody></table></div></div><div class="demo-notice">${icon("info", 15)} <span>Replay controls are demonstration-only in this browser build. The server-side dashboard API can requeue dead-letter jobs when connected to a queue.</span></div></div>`;
}

function renderAnalytics(): string {
  const bars = [
    34, 51, 43, 65, 58, 75, 62, 83, 72, 94, 77, 88, 68, 96, 80, 72, 90, 100, 76, 85, 91, 69, 96, 82
  ];
  return `<div class="page-content">${pageHeading("WORKSPACE INSIGHTS", "Analytics", "Understand how your GitHub Apps and automations are performing.", `<button class="button button-secondary" data-action="export-analytics">${icon("download", 15)} Export report</button>`)}<div class="stat-grid">${statCard("Total events", "32,840", "Last 30 days", "inbox", "blue", "+18.4%")}${statCard("Successful runs", "31,982", "Workflow executions", "check", "mint", "+12.8%")}${statCard("Avg. processing time", "246 ms", "Across worker pool", "clock", "purple", "−6.2%")}${statCard("Failure rate", "0.26%", "Excluding retries", "shield", "orange", "−0.08%")}</div><div class="analytics-grid"><section class="panel"><div class="panel-heading"><div><h2>Event activity</h2><p>Incoming webhook volume · last 24 hours</p></div><span class="tag tag-neutral">24 hours</span></div><div class="analytics-bars">${bars.map((h, i) => `<div class="analytics-bar-column"><div style="height:${h}%"></div><span>${i % 3 === 0 ? `${String(i).padStart(2, "0")}:00` : ""}</span></div>`).join("")}</div></section><section class="panel"><div class="panel-heading"><div><h2>Events by type</h2><p>Delivery distribution</p></div></div><div class="event-breakdown">${[
    { n: "Issues", v: 42, c: "#3b82f6" },
    { n: "Pull requests", v: 31, c: "#8b78ec" },
    { n: "Checks", v: 17, c: "#22b98d" },
    { n: "Other", v: 10, c: "#f1ae60" }
  ]
    .map(
      (item) =>
        `<div class="breakdown-row"><div><span class="breakdown-dot" style="background:${item.c}"></span>${item.n}<b>${item.v}%</b></div><div class="progress-track"><span style="width:${item.v}%;background:${item.c}"></span></div></div>`
    )
    .join(
      ""
    )}</div></section></div><div class="demo-notice">${icon("info", 15)} <span>Analytics are sample values. Connect a metrics source or your observability backend for real workspace reporting.</span></div></div>`;
}

function renderSettings(): string {
  return `<div class="page-content">${pageHeading("WORKSPACE CONFIGURATION", "Settings", "Manage workspace preferences, defaults, and security options.")}
    <div class="settings-layout"><nav class="settings-tabs" aria-label="Settings sections"><button class="selected" data-settings-tab="general">General</button><button data-settings-tab="security">Security</button><button data-settings-tab="members">Members</button><button data-settings-tab="notifications">Notifications</button><button data-settings-tab="billing">Billing</button></nav><div class="settings-content"><section class="panel settings-panel"><div class="panel-heading"><div><h2>Workspace profile</h2><p>Basic information about your organization.</p></div></div><div class="field"><label for="workspace-name">Workspace name</label><input id="workspace-name" value="Acme Inc."><small>This name appears in your OctoForge console.</small></div><div class="field"><label for="workspace-slug">Workspace slug</label><input id="workspace-slug" value="acme-inc"><small>Used in URLs and API identifiers.</small></div><div class="field"><label for="workspace-email">Contact email</label><input id="workspace-email" type="email" value="engineering@acme.com"></div><div class="settings-footer"><span class="saved-note">Settings are stored in this browser demo.</span><button class="button button-primary" data-action="save-settings">Save changes</button></div></section><section class="panel settings-panel"><div class="panel-heading"><div><h2>Security defaults</h2><p>Recommended defaults for new GitHub Apps.</p></div></div><div class="toggle-row"><div><strong>Require HTTPS webhook URLs</strong><small>Reject insecure webhook endpoints in app drafts.</small></div><label class="switch"><input type="checkbox" checked disabled><span></span></label></div><div class="toggle-row"><div><strong>Prefer least-privilege permissions</strong><small>Start new apps with no access unless a permission is selected.</small></div><label class="switch"><input type="checkbox" checked disabled><span></span></label></div></section></div></div><div class="demo-notice">${icon("info", 15)} <span>Workspace authentication, multi-tenant access control and persistent settings require a connected control-plane API.</span></div></div>`;
}

export function renderView(state: RenderState): string {
  switch (state.route) {
    case "dashboard":
      return renderDashboard();
    case "apps":
      return renderApps();
    case "builder":
      return renderBuilder(state);
    case "installations":
      return renderInstallations();
    case "plugins":
      return renderPlugins();
    case "workflows":
      return renderWorkflows();
    case "schedules":
      return renderSchedules();
    case "deliveries":
      return renderDeliveries();
    case "replays":
      return renderReplays();
    case "analytics":
      return renderAnalytics();
    case "settings":
      return renderSettings();
  }
}

export function renderShell(state: RenderState): string {
  return `<div class="console-shell">${renderSidebar(state.route, state.sidebarOpen)}<div class="main-shell"><div class="mobile-scrim ${state.sidebarOpen ? "visible" : ""}" data-action="close-sidebar"></div>${renderTopbar(state.route)}<main id="main-content">${renderView(state)}</main></div></div><input type="file" id="manifest-import" accept="application/json,.json" hidden><div class="toast-region" id="toast-region" aria-live="polite"></div>`;
}
