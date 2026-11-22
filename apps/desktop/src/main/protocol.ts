import { readFile, stat } from "node:fs/promises";
import { extname, join, relative, resolve } from "node:path";
import {
  DESKTOP_READ_ID,
  DESKTOP_UPLOAD_ID,
} from "@avazal/schema/desktop/bridge";
import { ServerUnreachable } from "@avazal/schema/errors";
import { Schema } from "effect";
import { net, protocol } from "electron";
import { absorbCookies, apiHeaders, sessionIdentity } from "./auth/api-session";
import type { CookieJar } from "./auth/cookie-jar";
import type { MediaCache } from "./media/media-cache";
import { readController } from "./read-cancellation";
import { progressBody } from "./upload-progress";

const APP_SCHEME = "app";

const SHELL = "_shell.html";
const API_PREFIXES = ["/api/", "/v1/"];
const DROPPED_REQUEST_HEADERS = ["cookie", "origin", "host", "referer"];
const IMMUTABLE = "public, max-age=31536000, immutable";
const NO_STORE = "no-store";
const CHAT_FILE = /^\/v1\/chat\/workspaces\/[^/]+\/files\/[^/]+$/;

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon",
};

export const registerAppScheme = () =>
  protocol.registerSchemesAsPrivileged([
    {
      scheme: APP_SCHEME,
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        corsEnabled: true,
        stream: true,
        codeCache: true,
      },
    },
  ]);

export const contentSecurityPolicy = (devOrigin: string | undefined) =>
  [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${devOrigin ? ` ${devOrigin}` : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    `connect-src 'self'${devOrigin ? ` ${devOrigin} ${devOrigin.replace("http", "ws")}` : ""}`,
    "frame-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");

export const isApiPath = (pathname: string) =>
  API_PREFIXES.some((prefix) => pathname.startsWith(prefix));

export const apiCacheControl = (pathname: string, upstream: string | null) =>
  upstream !== null && CHAT_FILE.test(pathname) ? upstream : NO_STORE;

export const isBundleAsset = (pathname: string) =>
  pathname.startsWith("/assets/");

export const resolveAsset = (root: string, pathname: string) => {
  const decoded = decodeURIComponent(pathname);
  if (decoded.includes("\0")) {
    return null;
  }
  const file = resolve(root, `.${decoded}`);
  const inside = relative(root, file);
  return inside.startsWith("..") || inside === "" ? null : file;
};

const markDesktop = (html: string) =>
  html.replace("<html", "<html data-desktop");

const encodeUnreachable = Schema.encodeSync(ServerUnreachable);

const RETRY_DELAY_MS = 250;
const RETRYABLE_METHODS = new Set(["GET", "HEAD"]);

const describeFailure = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

const unreachable = () =>
  Response.json(encodeUnreachable(new ServerUnreachable({})), { status: 502 });

export interface ApiResult {
  readonly method: string;
  readonly ok: boolean;
  readonly pathname: string;
}

const cacheKeyOf = (
  cache: MediaCache | undefined,
  request: Request,
  url: URL,
  jar: CookieJar
) =>
  cache !== undefined &&
  request.method === "GET" &&
  !request.headers.has("range") &&
  CHAT_FILE.test(url.pathname)
    ? cache.keyOf(url.pathname + url.search, sessionIdentity(jar.header()))
    : null;

export type UploadProgressListener = (id: string, fraction: number) => void;

const requestBody = (
  body: ArrayBuffer | undefined,
  uploadId: string | null,
  onUploadProgress: UploadProgressListener
): Pick<RequestInit, "body"> & { readonly duplex?: "half" } => {
  if (body === undefined || body.byteLength === 0) {
    return {};
  }
  if (uploadId === null) {
    return { body };
  }
  return {
    body: progressBody(body, (fraction) =>
      onUploadProgress(uploadId, fraction)
    ),
    duplex: "half",
  };
};

const forwardToApi =
  (
    apiUrl: string,
    jar: CookieJar,
    onResult: (result: ApiResult) => void,
    onUploadProgress: UploadProgressListener,
    cache: MediaCache | undefined
  ) =>
  async (request: Request) => {
    const url = new URL(request.url);
    const cacheKey = cacheKeyOf(cache, request, url, jar);
    const cached =
      cacheKey === null || cache === undefined
        ? null
        : await cache.read(cacheKey).catch(() => null);
    if (cached !== null) {
      return cached;
    }
    const headers = new Headers(request.headers);
    const readId = headers.get(DESKTOP_READ_ID);
    headers.delete(DESKTOP_READ_ID);
    const uploadId = headers.get(DESKTOP_UPLOAD_ID);
    headers.delete(DESKTOP_UPLOAD_ID);
    const signal =
      readId && RETRYABLE_METHODS.has(request.method)
        ? AbortSignal.any([request.signal, readController(readId).signal])
        : request.signal;
    for (const name of DROPPED_REQUEST_HEADERS) {
      headers.delete(name);
    }
    for (const [name, value] of Object.entries(apiHeaders(jar))) {
      headers.set(name, value);
    }
    const body =
      request.method === "GET" || request.method === "HEAD"
        ? undefined
        : await request.arrayBuffer();
    const target = new URL(url.pathname + url.search, apiUrl).href;
    const send = () =>
      fetch(target, {
        method: request.method,
        signal,
        headers,
        redirect: "manual",
        cache: "no-store",
        ...requestBody(body, uploadId, onUploadProgress),
      });
    const response = await send()
      .catch(async (error: unknown) => {
        if (signal.aborted || !RETRYABLE_METHODS.has(request.method)) {
          throw error;
        }
        await new Promise((done) => setTimeout(done, RETRY_DELAY_MS));
        return send();
      })
      .catch((error: unknown) => {
        if (signal.aborted) {
          throw error;
        }
        console.error(
          `api ${request.method} ${url.pathname} failed: ${describeFailure(error)}`
        );
        return null;
      });
    if (response === null) {
      return unreachable();
    }
    absorbCookies(jar, response);
    onResult({
      method: request.method,
      ok: response.ok,
      pathname: url.pathname,
    });
    const out = new Headers(response.headers);
    out.delete("set-cookie");
    out.set(
      "cache-control",
      apiCacheControl(url.pathname, response.headers.get("cache-control"))
    );
    const forwarded = new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: out,
    });
    return cacheKey === null || cache === undefined
      ? forwarded
      : cache.keep(cacheKey, forwarded);
  };

const htmlResponse = (html: string, csp: string) =>
  new Response(markDesktop(html), {
    headers: {
      "content-type": TYPES[".html"] ?? "text/html",
      "content-security-policy": csp,
      "cache-control": "no-store",
    },
  });

const fileResponse = async (root: string, pathname: string, csp: string) => {
  const asset = resolveAsset(root, pathname);
  const found =
    asset && (await stat(asset).catch(() => null))?.isFile() ? asset : null;
  if (found === null && isBundleAsset(pathname)) {
    return new Response(null, { status: 404 });
  }
  if (found === null || extname(found) === ".html") {
    return htmlResponse(
      await readFile(found ?? join(root, SHELL), "utf8"),
      csp
    );
  }
  return new Response(await readFile(found), {
    headers: {
      "content-type": TYPES[extname(found)] ?? "application/octet-stream",
      ...(isBundleAsset(pathname) ? { "cache-control": IMMUTABLE } : {}),
    },
  });
};

const devResponse = async (devUrl: string, request: Request, csp: string) => {
  const url = new URL(request.url);
  const response = await net.fetch(
    new URL(url.pathname + url.search, devUrl).href,
    { bypassCustomProtocolHandlers: true, headers: request.headers }
  );
  const type = response.headers.get("content-type") ?? "";
  return type.includes("text/html")
    ? htmlResponse(await response.text(), csp)
    : new Response(response.body, {
        status: response.status,
        headers: { "content-type": type, "cache-control": "no-store" },
      });
};

export const serveApp = ({
  apiUrl,
  devUrl,
  jar,
  mediaCache,
  root,
  onApiResult = () => undefined,
  onUploadProgress = () => undefined,
}: {
  readonly apiUrl: string;
  readonly mediaCache?: MediaCache;
  readonly devUrl: string | undefined;
  readonly jar: Promise<CookieJar>;
  readonly onApiResult?: (result: ApiResult) => void;
  readonly onUploadProgress?: UploadProgressListener;
  readonly root: string;
}) => {
  const forward = jar.then((ready) =>
    forwardToApi(apiUrl, ready, onApiResult, onUploadProgress, mediaCache)
  );
  const csp = contentSecurityPolicy(
    devUrl ? new URL(devUrl).origin : undefined
  );
  protocol.handle(APP_SCHEME, (request) => {
    const { pathname } = new URL(request.url);
    if (isApiPath(pathname)) {
      return forward.then((send) => send(request));
    }
    return devUrl
      ? devResponse(devUrl, request, csp)
      : fileResponse(root, pathname, csp);
  });
};
