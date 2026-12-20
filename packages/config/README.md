# @octoforge/config

Size-bounded YAML loading and structural validation for `.github/octoforge.yml`.

```yaml
version: 1
plugins:
  auto-label:
    enabled: true
    rules:
      - pattern: "bug"
        labels: [bug, needs-triage]
```

```ts
import { loadConfig } from "@octoforge/config";
const config = await loadConfig(".github/octoforge.yml");
```

The root must contain `version: 1` and a `plugins` mapping. Plugin entries must be objects; `enabled`, when present, must be boolean. Plugin-specific rule schemas are owned by each plugin and must be validated by that plugin. The package rejects duplicate YAML keys and applies a default 1 MB size limit.

Node.js 24+. ESM only.
