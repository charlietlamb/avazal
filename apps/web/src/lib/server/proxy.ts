import { ServerUnreachable } from "@avazal/schema/errors";
import { AUTH_BASE_PATH } from "@avazal/schema/public/oauth";
import { Schema } from "effect";
import { serverUrl } from "./server-url";

const METHODS_WITHOUT_BODY = new Set(["GET", "HEAD"]);

const FORGEABLE_SITES = new Set(["cross-site", "same-site"]);

export interface Upstream {
  readonly authBasePath: string;
  readonly maxBodyBytes?: number;
  readonly ownSiteWritesOnly?: boolean;
  readonly path?: (pathname: string) => string;
  readonly setting: string;
  readonly url: () => string;
}

const workspace: Upstream = {
  authBasePath: AUTH_BASE_PATH,
  setting: "AUTH_SERVER_URL or BETTER_AUTH_URL",
  url: serverUrl,
};

export function proxyToServer({ request }: { request: Request }) {
  return forward(workspace, request);
}

export const apiProxyHandlers = {
  GET: proxyToServer,
  POST: proxyToServer,
  PUT: proxyToServer,
  PATCH: proxyToServer,
  DELETE: proxyToServer,
};

const hostOf = (origin: string) =>
  URL.canParse(origin) ? new URL(origin).host : null;

const isForgedWrite = (request: Request, host: string) => {
  const { headers } = request;
  if (
    METHODS_WITHOUT_BODY.has(request.method.toUpperCase()) ||
    !headers.has("cookie") ||
    headers.has("authorization")
  ) {
    return false;
  }
  const origin = headers.get("origin");
  return (
    (origin !== null && hostOf(origin) !== host) ||
    FORGEABLE_SITES.has(headers.get("sec-fetch-site") ?? "")
  );
};

const exceeds = (bytes: number, limit: number | undefined) =>
  limit !== undefined && bytes > limit;

const tooLarge = () => new Response("Request body too large", { status: 413 });

export async function forward(upstream: Upstream, request: Request) {
  const baseUrl = upstream.url();
  if (!baseUrl) {
    return new Response(`${upstream.setting} is not configured`, {
      status: 500,
    });
  }

  const incoming = new URL(request.url);
  const host = request.headers.get("host") ?? incoming.host;
  if (upstream.ownSiteWritesOnly && isForgedWrite(request, host)) {
    return new Response("Cross-site request refused", { status: 403 });
  }
  if (
    exceeds(
      Number(request.headers.get("content-length")),
      upstream.maxBodyBytes
    )
  ) {
    return tooLarge();
  }

  const pathname = upstream.path?.(incoming.pathname) ?? incoming.pathname;
  const target = new URL(pathname + incoming.search, baseUrl);
  const headers = new Headers(request.headers);
  headers.set("accept-encoding", "identity");
  headers.set("x-forwarded-host", host);
  headers.delete("host");
  headers.delete("content-length");
  headers.delete("transfer-encoding");

  const body = METHODS_WITHOUT_BODY.has(request.method.toUpperCase())
    ? undefined
    : await request.arrayBuffer();
  if (exceeds(body?.byteLength ?? 0, upstream.maxBodyBytes)) {
    return tooLarge();
  }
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
