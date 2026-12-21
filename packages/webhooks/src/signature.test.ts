import { describe, expect, it } from "vitest";
import { signWebhookPayload, verifyWebhookSignature } from "./signature.js";

describe("GitHub webhook signatures", () => {
  it("matches GitHub's published HMAC-SHA256 test vector", () => {
    const secret = "It's a Secret to Everybody";
    const payload = new TextEncoder().encode("Hello, World!");
    const signature = signWebhookPayload(payload, secret);
    expect(signature).toBe(
      "sha256=757107ea0eb2509fc211221cce984b8a37570b6d7586c22c46f4379c8b043e17"
    );
    expect(verifyWebhookSignature(payload, signature, secret)).toBe(true);
  });
  it("rejects missing, malformed and incorrect signatures", () => {
    const body = new TextEncoder().encode("payload");
    expect(verifyWebhookSignature(body, undefined, "secret")).toBe(false);
    expect(verifyWebhookSignature(body, "sha1=abc", "secret")).toBe(false);
    expect(verifyWebhookSignature(body, signWebhookPayload(body, "wrong"), "secret")).toBe(false);
  });
});
