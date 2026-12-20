import { definePlugin, type EventContext, type EventName } from "@octoforge/core";
import type { InstallationOctokit } from "@octoforge/github";

interface LabelRule { pattern: string; labels: string[]; }
interface AutoLabelConfig { plugins?: { "auto-label"?: { enabled?: boolean; rules?: LabelRule[] } }; }

/** Matches literal, case-insensitive title fragments. It intentionally does not execute user-supplied regex. */
export function matchingLabels(title: string, rules: LabelRule[] = []): string[] {
  const labels = new Set<string>();
  const normalizedTitle = title.toLowerCase();
  for (const rule of rules) {
    if (typeof rule.pattern !== "string" || rule.pattern.length === 0 || rule.pattern.length > 200 || !Array.isArray(rule.labels)) continue;
    if (!normalizedTitle.includes(rule.pattern.toLowerCase())) continue;
    for (const label of rule.labels) {
      if (typeof label === "string" && label.trim().length > 0 && label.length <= 50) labels.add(label.trim());
    }
  }
  return [...labels];
}

export const autoLabelPlugin = definePlugin<InstallationOctokit>({
  manifest: {
    name: "auto-label",
    version: "0.1.0",
    events: ["issues.opened", "pull_request.opened"],
    permissions: { issues: "write", pull_requests: "write" }
  },
  setup(app) {
    const apply = async (context: EventContext<EventName, InstallationOctokit>): Promise<void> => {
      const config = context.config as AutoLabelConfig;
      const pluginConfig = config.plugins?.["auto-label"];
      if (pluginConfig?.enabled === false) return;
      const payload = context.payload as {
        repository: { owner: { login: string }; name: string };
        issue?: { number: number; title: string };
        pull_request?: { number: number; title: string };
      };
      const target = payload.issue ?? payload.pull_request;
      if (!target) return;
      const labels = matchingLabels(target.title, pluginConfig?.rules);
      if (labels.length === 0) return;
      await context.octokit.rest.issues.addLabels({
        owner: payload.repository.owner.login,
        repo: payload.repository.name,
        issue_number: target.number,
        labels
      });
      context.log.info("Applied automatic labels", { labels, issueNumber: target.number });
    };
    app.on("issues.opened", apply);
    app.on("pull_request.opened", apply);
  }
});
