# Plugin marketplace and trust

OctoForge 1.2 verifies a signed registry envelope using Ed25519 and a public key pinned out-of-band by the application operator. The signature covers the exact UTF-8 `payload` string. A successful signature check confirms registry integrity and signer identity; it is not a security audit of plugin source.

Operators should enforce publisher allow-lists, allowed GitHub permissions and package-host allow-lists. Package archives are not downloaded or executed by this package. Review source, use immutable package versions and verify package integrity through your package manager. Plugins remain trusted in-process code with the app's privileges unless separately sandboxed.
