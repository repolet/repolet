import type { PermissionDefinition } from "./types";

export const PERMISSIONS: PermissionDefinition[] = [
  {
    id: "actions",
    label: "Actions",
    description: "Manage GitHub Actions workflows and runs.",
    category: "Repository",
    events: ["workflow_run", "workflow_job"]
  },
  {
    id: "administration",
    label: "Administration",
    description: "Manage repository settings and collaborators.",
    category: "Repository",
    events: ["repository", "member"]
  },
  {
    id: "checks",
    label: "Checks",
    description: "Create check runs and check suites.",
    category: "Repository",
    events: ["check_run", "check_suite"]
  },
  {
    id: "contents",
    label: "Contents",
    description: "Read and write repository files and commits.",
    category: "Repository",
    events: ["push", "create", "delete"]
  },
  {
    id: "deployments",
    label: "Deployments",
    description: "Create and manage deployment statuses.",
    category: "Repository",
    events: ["deployment", "deployment_status"]
  },
  {
    id: "issues",
    label: "Issues",
    description: "Manage issues, labels, milestones and comments.",
    category: "Repository",
    events: ["issues", "issue_comment", "label", "milestone"]
  },
  {
    id: "metadata",
    label: "Metadata",
    description: "Read repository metadata. GitHub grants this automatically.",
    category: "Repository",
    events: []
  },
  {
    id: "pull_requests",
    label: "Pull requests",
    description: "Manage pull requests, reviews and comments.",
    category: "Repository",
    events: ["pull_request", "pull_request_review", "pull_request_review_comment"]
  },
  {
    id: "statuses",
    label: "Commit statuses",
    description: "Create and read commit statuses.",
    category: "Repository",
    events: ["status"]
  },
  {
    id: "workflows",
    label: "Workflows",
    description: "Update workflow files in a repository.",
    category: "Repository",
    events: ["workflow_run", "workflow_job"]
  },
  {
    id: "members",
    label: "Members",
    description: "Read organization membership information.",
    category: "Organization",
    events: ["member", "membership"]
  },
  {
    id: "organization_administration",
    label: "Organization administration",
    description: "Manage organization settings and policies.",
    category: "Organization",
    events: ["organization"]
  },
  {
    id: "organization_hooks",
    label: "Organization hooks",
    description: "Manage organization webhooks.",
    category: "Organization",
    events: ["org_block"]
  },
  {
    id: "email_addresses",
    label: "Email addresses",
    description: "Read user email addresses.",
    category: "Account",
    events: []
  }
];

export const EVENT_GROUPS = [
  { title: "Issues", items: ["issues", "issue_comment", "label", "milestone"] },
  {
    title: "Pull requests",
    items: [
      "pull_request",
      "pull_request_review",
      "pull_request_review_comment",
      "pull_request_review_thread"
    ]
  },
  {
    title: "Checks & CI",
    items: ["check_run", "check_suite", "workflow_run", "workflow_job", "status"]
  },
  {
    title: "Repository",
    items: ["push", "create", "delete", "release", "repository", "deployment", "deployment_status"]
  },
  { title: "Organization", items: ["member", "membership", "organization", "team", "team_add"] }
] as const;

export const ICONS: Record<string, string> = {
  dashboard:
    '<rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="5" rx="1.5"/><rect x="13" y="10" width="8" height="11" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/>',
  github:
    '<path d="M9 19c-4.3 1.4-4.3-2.5-6-3m12 6v-3.9a3.4 3.4 0 0 0-.9-2.6c3-.3 6.1-1.5 6.1-6.7a5.2 5.2 0 0 0-1.4-3.6 4.8 4.8 0 0 0-.1-3.6s-1.2-.4-3.7 1.4a12.8 12.8 0 0 0-6.7 0C5.8 1.2 4.6 1.6 4.6 1.6a4.8 4.8 0 0 0-.1 3.6A5.2 5.2 0 0 0 3.1 8.8c0 5.2 3.1 6.4 6.1 6.7A3.4 3.4 0 0 0 8.3 18v4"/><path d="M3 16c.8.5 1.4 1.1 2 2"/>',
  puzzle:
    '<path d="M20.5 13H17a2 2 0 1 0-4 0h-3v-3a2 2 0 1 0 0-4V2.5H6.5V6a2 2 0 1 0 0 4H3v10h10v-3a2 2 0 1 0 4 0h3.5z"/>',
  workflow:
    '<circle cx="6" cy="5" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M6 7.5v4a3 3 0 0 0 3 3h6a3 3 0 0 1 3 3V16.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  inbox: '<path d="M4 4h16l2 11h-6l-2 3h-4l-2-3H2z"/><path d="M2 15h6l2 3h4l2-3h6"/>',
  replay:
    '<path d="M3 11a9 9 0 0 1 15.3-6.4L21 7"/><path d="M21 2v5h-5M21 13a9 9 0 0 1-15.3 6.4L3 17"/><path d="M3 22v-5h5"/>',
  chart: '<path d="M3 3v18h18"/><path d="m7 14 4-4 3 2 6-7"/>',
  settings:
    '<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.6.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.6-.9l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.9l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.6-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.6.9l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.9Z" transform="translate(-1 -1)"/>',
  book: '<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 4.5v17M8 6h8M8 10h8"/>',
  users:
    '<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  shield: '<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5M12 3v12"/>',
  arrow: '<path d="M5 12h14M12 5l7 7-7 7"/>',
  external:
    '<path d="M14 3h7v7M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/>',
  moon: '<path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  download:
    '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5M12 15V3"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  chevron: '<path d="m9 18 6-6-6-6"/>',
  close: '<path d="m18 6-12 12M6 6l12 12"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  bolt: '<path d="m13 2-3 8h7l-6 12 2-9H6z"/>',
  building:
    '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 21V9h6v12M7 7h.01M12 7h.01M17 7h.01M7 12h.01M17 12h.01"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h8"/>',
  database:
    '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  key: '<circle cx="8" cy="15" r="5"/><path d="m11.5 11.5 8-8L22 6l-2 2 2 2-3 3-2-2-2 2"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  robot:
    '<rect x="4" y="7" width="16" height="13" rx="4"/><path d="M12 7V4m-2 0h4M2 12h2m16 0h2M8 13h.01M16 13h.01M9 17h6"/><circle cx="12" cy="3" r="1"/>'
};

export function icon(name: string, size = 18, className = ""): string {
  const content = ICONS[name] ?? ICONS.file ?? "";
  return `<svg class="icon ${className}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${content}</svg>`;
}

export const NAV_SECTIONS = [
  {
    label: "WORKSPACE",
    items: [
      { id: "dashboard", label: "Dashboard", icon: "dashboard" },
      { id: "apps", label: "GitHub Apps", icon: "github" },
      { id: "installations", label: "Installations", icon: "building" },
      { id: "plugins", label: "Plugins", icon: "puzzle" },
      { id: "workflows", label: "Workflows", icon: "workflow" },
      { id: "schedules", label: "Schedules", icon: "clock" },
      { id: "deliveries", label: "Deliveries", icon: "inbox" },
      { id: "replays", label: "Replays", icon: "replay" },
      { id: "analytics", label: "Analytics", icon: "chart" },
      { id: "settings", label: "Settings", icon: "settings" }
    ]
  },
  {
    label: "RESOURCES",
    items: [
      { id: "docs", label: "Documentation", icon: "book", external: true, href: "../../website/" },
      { id: "examples", label: "Examples", icon: "file", external: true, href: "../../examples/" },
      {
        id: "marketplace",
        label: "Marketplace",
        icon: "puzzle",
        external: true,
        href: "#marketplace"
      },
      { id: "community", label: "Community", icon: "users", external: true, href: "#community" }
    ]
  }
] as const;
