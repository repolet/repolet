import { createHmac, timingSafeEqual } from "node:crypto";

/** Verifies GitHub's X-Hub-Signature-256 header against the unmodified request body. */
export function verifyWebhookSignature(
  rawBody: Uint8Array,
  signature: string | undefined,
  secret: string
): boolean {
  if (!signature || !secret || !/^sha256=[0-9a-f]{64}$/i.test(signature)) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest();
  const suppliedHex = signature.slice("sha256=".length);
  const supplied = Buffer.from(suppliedHex, "hex");
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

export function signWebhookPayload(rawBody: Uint8Array, secret: string): string {
  return `sha256=${createHmac("sha256", secret).update(rawBody).digest("hex")}`;
}
