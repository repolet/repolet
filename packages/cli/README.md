# @repolet/cli

Command-line utilities for Repolet.

```bash
repolet --help
repolet create my-github-app
repolet doctor
repolet manifest
repolet dev
repolet start
```

`create` scaffolds a PostgreSQL-backed TypeScript starter without overwriting an existing directory. `doctor` checks Node version, App ID, RSA PEM key, webhook secret and PostgreSQL URL syntax. `manifest` writes an editable GitHub App manifest template; it does not create or install the App. `dev` runs the local TypeScript entry point and forwards shutdown signals.

Run `doctor` from the generated app directory after creating `.env` and placing the private key at the configured path.

Node.js 24+. ESM only.

## v1.2 developer commands

```bash
repolet plugin validate ./plugin-entry.json
repolet workflow validate ./workflow.json
repolet schedule next "0 9 * * 1-5" 2026-12-21T00:00:00Z
repolet marketplace verify ./registry-envelope.json --public-key ./registry-public.pem
```

Schedule times are UTC. Registry verification checks the Ed25519 signature and catalog metadata; it does not install or execute plugin packages.
