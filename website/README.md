# OctoForge documentation website

The public home for OctoForge documentation, guides and the official/community app showcase. Built with [Eleventy 3.1.8](https://www.11ty.dev/) and Nunjucks, inspired by the information architecture of the Probot documentation and app showcase—not a copy of its branding or source.

## Local development

From the monorepo root:

```bash
pnpm install
pnpm site:dev
```

The site runs at `http://localhost:8080` by default. To build static output:

```bash
pnpm site:build
```

Generated output is written to `website/_site/` and should not be committed.

## Canonical documentation

The Markdown files in the monorepo root `docs/` directory are canonical. Before each build, `scripts/sync-docs.mjs` copies them into `src/docs/`; Eleventy renders each document with the shared documentation layout. Edit `/docs/*.md`, not the generated directory.

## Content

- `src/index.njk` — project homepage.
- `src/docs/index.njk` — documentation landing page.
- `src/apps/` — official plugin and community showcase pages.
- `src/guides/` — task-oriented guides.
- `src/_data/apps.js` — app catalogue data.
- `src/_data/docs.js` — documentation navigation metadata.
- `src/assets/` — CSS, JavaScript and brand assets.

## Deploy to GitHub Pages

The workflow `.github/workflows/deploy-docs.yml` builds and deploys the site from the `main` branch. In repository Settings → Pages, choose **GitHub Actions** as the source.

The workflow sets a path prefix for project pages. For a custom domain, set `SITE_PATH_PREFIX` to `/` and configure `SITE_URL` to the canonical HTTPS origin. `OCTOFORGE_REPO_URL` can be set to add the canonical repository links in the navigation and community page.

## Submit an app

Community app entries are intentionally reviewed. Follow the checklist on `/community/`: public source, maintainer contact, install/configuration instructions, permission declarations, a license, tests/demonstration, and a concise security note. A listing is not a security audit or endorsement.
