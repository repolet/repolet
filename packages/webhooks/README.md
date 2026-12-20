# @octoforge/webhooks

Receives GitHub webhook bodies, verifies `X-Hub-Signature-256` with HMAC-SHA256 and constant-time comparison, normalizes event/action names, and enqueues deliveries before the HTTP adapter acknowledges them. Pass the original raw request bytes; never re-serialize the JSON before verification.
