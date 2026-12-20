# @octoforge/plugin-auto-label

A first-party OctoForge plugin that applies labels to newly opened issues and pull requests using literal, case-insensitive title fragments.

```yaml
version: 1
plugins:
  auto-label:
    enabled: true
    rules:
      - pattern: "bug"
        labels: [bug, needs-triage]
```

The plugin declares `issues: write`, which is sufficient for the GitHub issue-label endpoint used for both issue and pull-request conversation numbers. It intentionally does not evaluate user-provided regular expressions, avoiding regex denial-of-service exposure. Labels are trimmed, length-limited, control-character checked and deduplicated case-insensitively.

Handlers are at-least-once. GitHub's label endpoint is effectively repeatable for the same label set, but plugin consumers should still validate rule configuration and permissions.

Node.js 24+. ESM only.
