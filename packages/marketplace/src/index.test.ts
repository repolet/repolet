import { generateKeyPairSync, sign } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyRegistryEnvelope } from "./index.js";

function signedRegistry() {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const payload = JSON.stringify({
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    plugins: [
      {
        name: "@prohook/plugin-triage",
        version: "1.0.0",
        description: "Triage issues",
        publisher: { id: "prohook", displayName: "ProHook" },
        manifestUrl: "https://registry.example/plugins/triage.json",
        packageUrl: "https://registry.example/plugins/triage.tgz",
        integrity: "sha512-" + Buffer.alloc(64, 7).toString("base64"),
        events: ["issues.opened"],
        permissions: { issues: "write" },
        tags: ["issues"]
      }
    ]
  });
  return {
    publicKey,
    envelope: {
      keyId: "test-key",
      payload,
      signature: sign(null, Buffer.from(payload), privateKey).toString("base64")
    }
  };
}

describe("signed plugin registry", () => {
  it("verifies signature and validates catalog entries", () => {
    const { publicKey, envelope } = signedRegistry();
    const registry = verifyRegistryEnvelope(envelope, publicKey, {
      allowedPublishers: ["prohook"],
      allowedPermissions: { issues: "write" }
    });
    expect(registry.payload.plugins[0]?.name).toBe("@prohook/plugin-triage");
    expect(registry.payloadSha256).toHaveLength(64);
  });
  it("rejects modified payloads", () => {
    const { publicKey, envelope } = signedRegistry();
    expect(() =>
      verifyRegistryEnvelope({ ...envelope, payload: envelope.payload + " " }, publicKey)
    ).toThrow(/signature/i);
  });
  it("rejects untrusted publishers and excessive permissions", () => {
    const { publicKey, envelope } = signedRegistry();
    expect(() =>
      verifyRegistryEnvelope(envelope, publicKey, { allowedPublishers: ["other"] })
    ).toThrow(/not trusted/i);
    expect(() =>
      verifyRegistryEnvelope(envelope, publicKey, { allowedPermissions: { issues: "read" } })
    ).toThrow(/not allowed/i);
  });
});
