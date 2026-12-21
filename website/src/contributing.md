---
layout: layouts/page.njk
permalink: /contributing/index.html
title: Contributing
eyebrow: PROJECT
heading: Help shape the forge.
description: Guidelines for contributing code, docs, plugins and examples to OctoForge.
---

## Ways to contribute

You can improve the framework, propose a new plugin, add examples or make the documentation clearer. For significant changes, open an issue or discussion first so maintainers can agree on scope and compatibility.

## Development setup

```bash
corepack enable
corepack prepare pnpm@12.30.1 --activate
pnpm install
pnpm build
pnpm test
pnpm lint
pnpm site:build
```

## Documentation workflow

The website reads the canonical Markdown pages from the repository-level `docs/` directory. Edit those files—not the generated `website/src/docs/` directory. The `site:build` command syncs canonical docs before Eleventy renders them.

## Pull requests

- Keep changes scoped and explain the user-facing impact.
- Add or update tests for changed behaviour.
- Update package READMEs and docs where relevant.
- Include a Changesets entry when a published package changes.
- Do not commit credentials, private keys, lockfile secrets or generated site output.
