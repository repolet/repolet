export const INSTALLATIONS = [
  {
    id: 1,
    owner: "acme-inc",
    type: "Organization",
    repositories: 18,
    apps: 3,
    status: "Active",
    avatar: "A"
  },
  {
    id: 2,
    owner: "octo-labs",
    type: "Organization",
    repositories: 7,
    apps: 2,
    status: "Active",
    avatar: "O"
  },
  {
    id: 3,
    owner: "octocat",
    type: "Personal account",
    repositories: 4,
    apps: 1,
    status: "Suspended",
    avatar: "O"
  }
];

export const PLUGINS = [
  {
    id: "auto-label",
    name: "Auto Label",
    package: "@octoforge/plugin-auto-label",
    description: "Apply consistent labels to newly opened issues and pull requests.",
    category: "Triage",
    version: "1.2.0",
    enabled: true,
    installs: "2.4k",
    icon: "#",
    color: "mint"
  },
  {
    id: "pr-title",
    name: "PR Title Check",
    package: "@octoforge/plugin-pr-title",
    description: "Validate Conventional Commit titles and publish GitHub Check Runs.",
    category: "Quality",
    version: "1.2.0",
    enabled: true,
    installs: "1.8k",
    icon: "✓",
    color: "violet"
  },
  {
    id: "release-notes",
    name: "Release Notes",
    package: "@octoforge/plugin-release-notes",
    description: "Draft release notes from merged pull requests and labels.",
    category: "Releases",
    version: "Community",
    enabled: false,
    installs: "940",
    icon: "✎",
    color: "blue"
  },
  {
    id: "stale-cleanup",
    name: "Stale Cleanup",
    package: "@octoforge/plugin-stale-cleanup",
    description: "Find inactive issues and remind maintainers with configurable policies.",
    category: "Maintenance",
    version: "Community",
    enabled: false,
    installs: "720",
    icon: "◷",
    color: "orange"
  }
];

export const WORKFLOWS = [
  {
    id: "issue-triage",
    name: "Issue triage",
    description: "Label new issues and notify the maintainers.",
    trigger: "issues.opened",
    runs: 284,
    status: "Active",
    updated: "12 min ago"
  },
  {
    id: "pr-quality",
    name: "Pull request quality gate",
    description: "Check title conventions and required metadata.",
    trigger: "pull_request.opened",
    runs: 192,
    status: "Active",
    updated: "28 min ago"
  },
  {
    id: "release-digest",
    name: "Weekly release digest",
    description: "Build a summary from the week's merged pull requests.",
    trigger: "schedule.weekly",
    runs: 8,
    status: "Paused",
    updated: "Yesterday"
  }
];

export const SCHEDULES = [
  {
    id: "weekly-digest",
    name: "Weekly release digest",
    cron: "0 9 * * 1",
    timezone: "UTC",
    next: "Mon, 09:00",
    status: "Active"
  },
  {
    id: "stale-scan",
    name: "Stale issue scan",
    cron: "0 */6 * * *",
    timezone: "UTC",
    next: "In 2 hours",
    status: "Active"
  },
  {
    id: "monthly-report",
    name: "Monthly activity report",
    cron: "0 8 1 * *",
    timezone: "UTC",
    next: "Jan 1, 08:00",
    status: "Paused"
  }
];

export const DELIVERIES = [
  {
    id: "dly_9f4a2c",
    event: "issues.opened",
    repo: "acme-inc/api",
    status: "Completed",
    attempts: 1,
    time: "2 min ago",
    duration: "184 ms"
  },
  {
    id: "dly_8b31d7",
    event: "pull_request.opened",
    repo: "acme-inc/web",
    status: "Completed",
    attempts: 1,
    time: "5 min ago",
    duration: "392 ms"
  },
  {
    id: "dly_62ac91",
    event: "issue_comment.created",
    repo: "octo-labs/docs",
    status: "Retrying",
    attempts: 2,
    time: "8 min ago",
    duration: "—"
  },
  {
    id: "dly_51bd20",
    event: "check_suite.completed",
    repo: "acme-inc/api",
    status: "Dead letter",
    attempts: 5,
    time: "17 min ago",
    duration: "—"
  },
  {
    id: "dly_20ce4a",
    event: "release.published",
    repo: "acme-inc/cli",
    status: "Completed",
    attempts: 1,
    time: "33 min ago",
    duration: "211 ms"
  }
];

export const ACTIVITY = [
  {
    title: "Issue triage workflow completed",
    detail: "acme-inc/api · #482",
    time: "2 minutes ago",
    icon: "check",
    color: "green"
  },
  {
    title: "New pull request received",
    detail: "acme-inc/web · #129",
    time: "5 minutes ago",
    icon: "github",
    color: "blue"
  },
  {
    title: "Delivery moved to dead letter",
    detail: "acme-inc/api · check_suite.completed",
    time: "17 minutes ago",
    icon: "alert",
    color: "orange"
  },
  {
    title: "Plugin settings updated",
    detail: "PR Title Check · Acme Inc.",
    time: "1 hour ago",
    icon: "puzzle",
    color: "violet"
  }
];
