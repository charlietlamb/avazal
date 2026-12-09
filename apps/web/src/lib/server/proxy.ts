import {
  PRODUCT_ACTIVITY_BODY_LIMIT,
  PRODUCT_ACTIVITY_PATH,
  PRODUCT_ORIGIN,
} from "@avazal/schema/analytics/product-activity";
import { ServerUnreachable } from "@avazal/schema/errors";
import { AUTH_BASE_PATH } from "@avazal/schema/public/oauth";
import { Schema } from "effect";
import { serverUrl } from "./server-url";

const TRAILING_SLASHES = /\/+$/;

const METHODS_WITHOUT_BODY = new Set(["GET", "HEAD"]);

const FORGEABLE_SITES = new Set(["cross-site", "same-site"]);

export interface SessionWrites {
  readonly trustedOrigins: () => readonly string[];
  readonly usesSession: (headers: Headers) => boolean;
}

export interface Upstream {
  readonly authBasePath: string;
  readonly maxBodyBytes?: number;
  readonly path?: (pathname: string) => string;
  readonly sessionWrites?: SessionWrites;
  readonly setting: string;
  readonly url: () => string;
}

const workspace: Upstream = {
  authBasePath: AUTH_BASE_PATH,
  setting: "AUTH_SERVER_URL or BETTER_AUTH_URL",
  url: serverUrl,
};

export function proxyToServer({ request }: { request: Request }) {
  const incoming = new URL(request.url);
  if (incoming.pathname !== PRODUCT_ACTIVITY_PATH) {
    return forward(workspace, request);
  }
  return incoming.origin === PRODUCT_ORIGIN
    ? forward(
        { ...workspace, maxBodyBytes: PRODUCT_ACTIVITY_BODY_LIMIT },
        request
      )
    : Promise.resolve(new Response(null, { status: 404 }));
}

export const apiProxyHandlers = {
  GET: proxyToServer,
  POST: proxyToServer,
  PUT: proxyToServer,
  PATCH: proxyToServer,
  DELETE: proxyToServer,
};

const hasBody = (request: Request) =>
  !METHODS_WITHOUT_BODY.has(request.method.toUpperCase());

const isForgedWrite = (
  request: Request,
  { trustedOrigins, usesSession }: SessionWrites
) => {
  const { headers } = request;
  if (!(hasBody(request) && usesSession(headers))) {
    return false;
  }
  const origin = headers.get("origin");
  return (
    (origin !== null && !trustedOrigins().includes(origin)) ||
    FORGEABLE_SITES.has(headers.get("sec-fetch-site") ?? "")
  );
};

const bodyWithin = async (request: Request, limit: number | undefined) => {
  if (limit === undefined) {
    return request.arrayBuffer();
  }
  if (Number(request.headers.get("content-length")) > limit) {
    return null;
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of request.body ?? []) {
    size += chunk.byteLength;
    if (size > limit) {
      return null;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
};

export async function forward(upstream: Upstream, request: Request) {
  const baseUrl = upstream.url();
  if (!baseUrl) {
    return new Response(`${upstream.setting} is not configured`, {
      status: 500,
    });
  }

  const incoming = new URL(request.url);
  const host = request.headers.get("host") ?? incoming.host;
  if (
    upstream.sessionWrites &&
    isForgedWrite(request, upstream.sessionWrites)
  ) {
    return new Response("Cross-site request refused", { status: 403 });
  }
  const body = hasBody(request)
    ? await bodyWithin(request, upstream.maxBodyBytes)
    : undefined;
  if (body === null) {
    return new Response("Request body too large", { status: 413 });
  }

  const pathname = upstream.path?.(incoming.pathname) ?? incoming.pathname;
  const target = new URL(
    `${baseUrl.replace(TRAILING_SLASHES, "")}${pathname}${incoming.search}`
  );
  const headers = new Headers(request.headers);
  headers.set("accept-encoding", "identity");
  headers.set("x-forwarded-host", host);
  headers.delete("host");
  headers.delete("content-length");
  headers.delete("transfer-encoding");

  const authorizeNavigation =
    incoming.pathname === `${upstream.authBasePath}/oauth2/authorize` &&
    request.headers.get("sec-fetch-mode") !== "cors";

  return fetch(target, {
    headers,
    method: request.method,
    ...(authorizeNavigation ? { mode: "same-origin" } : {}),
    redirect: "manual",
    signal: request.signal,
    ...(body && body.byteLength > 0 ? { body } : {}),
  }).catch(unreachable);
}

const encodeUnreachable = Schema.encodeSync(ServerUnreachable);

const unreachable = () =>
  Response.json(encodeUnreachable(new ServerUnreachable({})), { status: 502 });
