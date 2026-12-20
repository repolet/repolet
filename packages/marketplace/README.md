# @octoforge/marketplace

Signed registry verification and plugin discovery for OctoForge.

## Security model

The client requires a pinned Ed25519 public key and verifies the exact UTF-8 payload bytes before parsing the registry. Publisher, permission and package-host policies are checked after signature verification. The package does **not** download, unpack or execute plugin code. Install reviewed packages through a package manager, pin versions and integrity, then run plugins only as trusted code in an isolated deployment boundary appropriate to your threat model.

Registry signing keys must be distributed out-of-band and rotated with an overlap period. A signed registry proves the catalog was signed by the pinned key; it does not prove that a plugin is safe.
