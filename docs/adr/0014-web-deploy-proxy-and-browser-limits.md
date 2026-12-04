# 0014. Web deploy, proxy and browser limits

Status: Accepted

## Context

The web app is deployed on Vercel but also runs on local http stacks and Nitro's dev server. Browsers limit keepalive bodies and HTTP/1.1 connections per origin, which shapes how requests and event streams are routed.

## Decisions

### Vercel rewrites API traffic at the CDN

On Vercel, absolute proxy rules compile to CDN rewrites, so API traffic and long-lived event streams skip the function. Local http stacks keep the in-app proxy (`src/lib/server/proxy.ts`). Relative rules would route streams through the function. Applies to `apps/web/vite.config.ts` (`apiOrigin`, `API_PREFIXES`).

### The dev image proxy needs its own handler

Nitro dev serves `Sec-Fetch-Dest: image` requests as static assets unless a route claims them, so the image proxy needs its own handler. Applies to `apps/web/src/server/image-proxy.ts` (default `defineHandler` export).

### Keepalive writes stay under 64 KB

Browsers cap in-flight keepalive bodies at 64 KB; larger sends stay ordinary, so `surviveUnload` only sets keepalive below `KEEPALIVE_LIMIT_BYTES` (60,000). Applies to `apps/web/src/chat/api/chat-write-api.ts` (`KEEPALIVE_LIMIT_BYTES`, `surviveUnload`).

### Live connections are shared per key

One live connection per key however many surfaces want it: split panes each mount their own pages, and browsers allow only six HTTP/1.1 streams per origin. Applies to `apps/web/src/lib/network/shared-connection.ts` (`shareConnection`).
