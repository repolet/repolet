import type { IncomingMessage, ServerResponse } from "node:http";

export type DeliveryStatus = "pending" | "processing" | "completed" | "dead";
export interface DeliverySummary {
  deliveryId: string;
  eventName: string;
  status: DeliveryStatus;
  attempts: number;
  receivedAt: string;
  processedAt?: string | null;
  lastError?: string | null;
}
export interface DeliveryInspector {
  listDeliveries(options: { status?: DeliveryStatus; limit: number }): Promise<DeliverySummary[]>;
  getDelivery(id: string): Promise<DeliverySummary | null>;
  requeueDead(id: string): Promise<boolean>;
}
export interface ReplayDashboardOptions {
  inspector: DeliveryInspector;
  authenticate: (request: IncomingMessage) => boolean | Promise<boolean>;
  authorizeReplay: (request: IncomingMessage) => boolean | Promise<boolean>;
  allowedOrigin: string;
  path?: string;
  maxBodyBytes?: number;
}
function send(
  response: ServerResponse,
  status: number,
  body: string,
  contentType = "application/json; charset=utf-8"
) {
  response.writeHead(status, {
    "content-type": contentType,
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "content-security-policy":
      "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'"
  });
  response.end(body);
}
function json(response: ServerResponse, status: number, value: unknown) {
  send(response, status, JSON.stringify(value));
}
function redact(value: string | null | undefined) {
  if (!value) return value;
  return value
    .slice(0, 1000)
    .replace(/\bgh[pousr]_[A-Za-z0-9_]{20,}\b/g, "[REDACTED]")
    .replace(/\bgithub_pat_[A-Za-z0-9_]{20,}\b/g, "[REDACTED]")
    .replace(/\bBearer\s+\S+/gi, "Bearer [REDACTED]");
}
function isSameOrigin(request: IncomingMessage, origin: string) {
  const value = request.headers.origin;
  if (!value) return false;
  try {
    return new URL(value).origin === new URL(origin).origin;
  } catch {
    return false;
  }
}
const HTML = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>OctoForge delivery replay</title><style>body{font:15px system-ui;max-width:1100px;margin:40px auto;padding:0 16px;color:#172033}h1{font-size:25px}button,select{padding:8px 12px}table{width:100%;border-collapse:collapse;margin-top:20px}td,th{text-align:left;border-bottom:1px solid #ddd;padding:9px}code{font-size:12px}.dead{color:#b42318}</style><h1>OctoForge webhook deliveries</h1><p>Authenticated operational interface. Replay is only available for dead-letter deliveries.</p><label>Status <select id="status"><option value="">All</option><option>pending</option><option>processing</option><option>completed</option><option>dead</option></select></label> <button id="refresh">Refresh</button><p id="message" role="status"></p><table><thead><tr><th>Delivery</th><th>Event</th><th>Status</th><th>Attempts</th><th>Received</th><th>Action</th></tr></thead><tbody id="rows"></tbody></table><script>const rows=document.querySelector('#rows'),msg=document.querySelector('#message');async function load(){const s=document.querySelector('#status').value;const r=await fetch('__BASE__/api/deliveries'+(s?'?status='+s:''),{credentials:'same-origin'});if(!r.ok){msg.textContent='Unable to load deliveries ('+r.status+')';return}const data=await r.json();rows.replaceChildren();for(const item of data.deliveries){const tr=document.createElement('tr');for(const val of [item.deliveryId,item.eventName,item.status,item.attempts,item.receivedAt]){const td=document.createElement('td');td.textContent=String(val);if(item.status==='dead'&&val==='dead')td.className='dead';tr.append(td)}const td=document.createElement('td');if(item.status==='dead'){const b=document.createElement('button');b.textContent='Replay';b.addEventListener('click',async()=>{b.disabled=true;const replay=await fetch('__BASE__/api/deliveries/'+encodeURIComponent(item.deliveryId)+'/replay',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'}});msg.textContent=replay.ok?'Delivery queued for replay':'Replay failed ('+replay.status+')';await load()});td.append(b)}tr.append(td);rows.append(tr)}msg.textContent=data.deliveries.length+' deliveries'}document.querySelector('#refresh').addEventListener('click',load);document.querySelector('#status').addEventListener('change',load);load()</script></html>`;

/** Mount behind HTTPS and a real authentication layer. Both read and replay routes require auth. */
export function createReplayDashboardHandler(options: ReplayDashboardOptions) {
  const base = options.path ?? "/__octoforge";
  const maxBody = options.maxBodyBytes ?? 1024;
  if (!/^\/[A-Za-z0-9/_-]*$/.test(base) || base.includes("..") || base.endsWith("/"))
    throw new TypeError("Dashboard path must be an absolute safe path without a trailing slash");
  if (!options.allowedOrigin) throw new TypeError("allowedOrigin is required");
  const configuredOrigin = new URL(options.allowedOrigin);
  if (
    configuredOrigin.origin !== options.allowedOrigin ||
    !(
      configuredOrigin.protocol === "https:" ||
      (configuredOrigin.protocol === "http:" &&
        (configuredOrigin.hostname === "localhost" || configuredOrigin.hostname === "127.0.0.1"))
    )
  )
    throw new TypeError(
      "allowedOrigin must be an HTTPS origin (or loopback HTTP for local development)"
    );
  if (!Number.isSafeInteger(maxBody) || maxBody < 0 || maxBody > 1_000_000)
    throw new TypeError("maxBodyBytes must be between 0 and 1000000");
  return async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    try {
      if (!(await options.authenticate(request))) {
        json(response, 401, { error: "unauthorized" });
        return;
      }
      const url = new URL(request.url ?? "/", options.allowedOrigin);
      const prefix = `${base}/api/deliveries`;
      if (request.method === "GET" && url.pathname === base) {
        send(response, 200, HTML.replaceAll("__BASE__", base), "text/html; charset=utf-8");
        return;
      }
      if (request.method === "GET" && url.pathname === prefix) {
        const raw = url.searchParams.get("status") ?? undefined;
        const allowed: DeliveryStatus[] = ["pending", "processing", "completed", "dead"];
        if (raw && !allowed.includes(raw as DeliveryStatus)) {
          json(response, 400, { error: "invalid status" });
          return;
        }
        const rawLimit = Number(url.searchParams.get("limit") ?? 50);
        if (!Number.isSafeInteger(rawLimit) || rawLimit < 1 || rawLimit > 200) {
          json(response, 400, { error: "limit must be 1-200" });
          return;
        }
        const deliveries = await options.inspector.listDeliveries({
          ...(raw ? { status: raw as DeliveryStatus } : {}),
          limit: rawLimit
        });
        json(response, 200, {
          deliveries: deliveries.map((item) => ({ ...item, lastError: redact(item.lastError) }))
        });
        return;
      }
      const escapedBase = base.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const match = url.pathname.match(
        new RegExp("^" + escapedBase + "/api/deliveries/([A-Za-z0-9._:-]{1,200})(?:/(replay))?$")
      );
      if (match && request.method === "GET" && !match[2]) {
        const delivery = await options.inspector.getDelivery(decodeURIComponent(match[1]!));
        if (!delivery) {
          json(response, 404, { error: "not found" });
          return;
        }
        json(response, 200, { delivery: { ...delivery, lastError: redact(delivery.lastError) } });
        return;
      }
      if (match && request.method === "POST" && match[2] === "replay") {
        if (!isSameOrigin(request, options.allowedOrigin)) {
          json(response, 403, { error: "cross-origin request rejected" });
          return;
        }
        if (!(await options.authorizeReplay(request))) {
          json(response, 403, { error: "replay permission required" });
          return;
        }
        const declaredLength = Number(request.headers["content-length"] ?? 0);
        if (Number.isFinite(declaredLength) && declaredLength > maxBody) {
          json(response, 413, { error: "request too large" });
          return;
        }
        let size = 0;
        for await (const chunk of request) {
          size += Buffer.byteLength(chunk);
          if (size > maxBody) {
            json(response, 413, { error: "request too large" });
            return;
          }
        }
        const id = decodeURIComponent(match[1]!);
        const ok = await options.inspector.requeueDead(id);
        if (!ok) {
          json(response, 409, { error: "delivery is not in dead-letter state" });
          return;
        }
        json(response, 202, { requeued: true, deliveryId: id });
        return;
      }
      json(response, 404, { error: "not found" });
    } catch {
      json(response, 500, { error: "internal dashboard error" });
    }
  };
}
