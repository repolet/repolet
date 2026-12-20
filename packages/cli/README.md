# @octoforge/cli

Command-line utilities for OctoForge.

```bash
octoforge --help
octoforge create my-github-app
octoforge doctor
octoforge manifest
octoforge dev
octoforge start
```

`create` scaffolds a PostgreSQL-backed TypeScript starter without overwriting an existing directory. `doctor` checks Node version, App ID, RSA PEM key, webhook secret and PostgreSQL URL syntax. `manifest` writes an editable GitHub App manifest template; it does not create or install the App. `dev` runs the local TypeScript entry point and forwards shutdown signals.

Run `doctor` from the generated app directory after creating `.env` and placing the private key at the configured path.

Node.js 24+. ESM only.
