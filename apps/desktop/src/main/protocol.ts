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
import { directUpload, isChatUpload } from "./direct-upload";
import type { MediaCache } from "./media/media-cache";
import { readController } from "./read-cancellation";
import { makeRevalidationCache } from "./revalidation-cache";
import { progressBody } from "./upload-progress";

const APP_SCHEME = "app";

const SHELL = "_shell.html";
const API_PREFIXES = ["/api/", "/v1/"];
const DROPPED_REQUEST_HEADERS = ["cookie", "origin", "host", "referer"];
const IMMUTABLE = "public, max-age=31536000, immutable";
const NO_STORE = "no-store";
const CONTENT_RANGE = /^bytes (\d+)-(\d+)\/(\d+)$/i;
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
    "media-src 'self' blob:",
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

const decodePath = (pathname: string) => {
  try {
    return decodeURIComponent(pathname);
  } catch {
    return null;
  }
};

export const resolveAsset = (root: string, pathname: string) => {
  const decoded = decodePath(pathname);
  if (decoded === null || decoded.includes("\0")) {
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

const isPlainGet = (request: Request) =>
  request.method === "GET" && !request.headers.has("range");

const cacheKeyOf = (
  cache: MediaCache | undefined,
  request: Request,
  url: URL,
  jar: CookieJar
) =>
  cache !== undefined && isPlainGet(request) && CHAT_FILE.test(url.pathname)
    ? cache.keyOf(url.pathname + url.search, sessionIdentity(jar.header()))
    : null;

const revalidationKeyOf = (request: Request, url: URL, jar: CookieJar) =>
  isPlainGet(request) && !CHAT_FILE.test(url.pathname)
    ? `${sessionIdentity(jar.header())}\0${url.pathname}${url.search}`
    : null;

const partialLength = (range: string | null) => {
  const match = range === null ? null : CONTENT_RANGE.exec(range);
  if (match === null) {
    return null;
  }
  const start = Number(match[1]);
  const end = Number(match[2]);
  const total = Number(match[3]);
  return Number.isSafeInteger(start) &&
    Number.isSafeInteger(end) &&
    Number.isSafeInteger(total) &&
    start <= end &&
    end < total
    ? String(end - start + 1)
    : null;
};

const restoreChatRangeLength = (headers: Headers) => {
  const transfer = headers.get("transfer-encoding")?.toLowerCase();
  if (
    headers.has("content-length") ||
    headers.get("content-type")?.toLowerCase().startsWith("multipart/") ||
    (transfer !== undefined && transfer !== "chunked")
  ) {
    return;
  }
  const length = partialLength(headers.get("content-range"));
  if (length !== null) {
    headers.delete("transfer-encoding");
    headers.set("content-length", length);
  }
};

export const apiResponseHeaders = (pathname: string, response: Response) => {
  const headers = new Headers(response.headers);
  headers.delete("set-cookie");
  if (headers.has("content-encoding")) {
    headers.delete("content-encoding");
    headers.delete("content-length");
  } else if (response.status === 206 && CHAT_FILE.test(pathname)) {
    restoreChatRangeLength(headers);
  }
  headers.set(
    "cache-control",
    apiCacheControl(pathname, response.headers.get("cache-control"))
  );
  return headers;
};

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

const outgoing = (request: Request, jar: CookieJar) => {
  const headers = new Headers(request.headers);
  const readId = headers.get(DESKTOP_READ_ID);
  const uploadId = headers.get(DESKTOP_UPLOAD_ID);
  for (const name of [
    DESKTOP_READ_ID,
    DESKTOP_UPLOAD_ID,
    ...DROPPED_REQUEST_HEADERS,
  ]) {
    headers.delete(name);
  }
  for (const [name, value] of Object.entries(apiHeaders(jar))) {
    headers.set(name, value);
  }
  const signal =
    readId && RETRYABLE_METHODS.has(request.method)
      ? AbortSignal.any([request.signal, readController(readId).signal])
      : request.signal;
  return { headers, signal, uploadId };
};

interface PendingUpload {
  readonly body: ArrayBuffer | undefined;
  readonly contentType: string | null;
  readonly method: string;
  readonly pathname: string;
  readonly uploadId: string | null;
}

const uploadToSlack = (
  apiUrl: string,
  jar: CookieJar,
  onUploadProgress: UploadProgressListener,
  { body, contentType, method, pathname, uploadId }: PendingUpload
) => {
  if (
    body === undefined ||
    uploadId === null ||
    !isChatUpload(method, pathname)
  ) {
    return Promise.resolve(null);
  }
  return directUpload({
    api: (path, json, type) =>
      fetch(new URL(path, apiUrl).href, {
        method: "POST",
        headers: { ...apiHeaders(jar), "content-type": type },
        body: json,
        redirect: "manual",
        cache: "no-store",
      }).then((response) => {
        absorbCookies(jar, response);
        return response;
      }),
    body,
    contentType,
    onProgress: (fraction) => onUploadProgress(uploadId, fraction),
    pathname,
  }).catch(() => null);
};

const forwardToApi = (
  apiUrl: string,
  jar: CookieJar,
  onResult: (result: ApiResult) => void,
  onUploadProgress: UploadProgressListener,
  cache: MediaCache | undefined
) => {
  const revalidation = makeRevalidationCache();
  return async (request: Request) => {
    const url = new URL(request.url);
    const cacheKey = cacheKeyOf(cache, request, url, jar);
    const revalidationKey = revalidationKeyOf(request, url, jar);
    const cached =
      cacheKey === null || cache === undefined
        ? null
        : await cache.read(cacheKey).catch(() => null);
    if (cached !== null) {
      return cached;
    }
    const { headers, signal, uploadId } = outgoing(request, jar);
    const body =
      request.method === "GET" || request.method === "HEAD"
        ? undefined
        : await request.arrayBuffer();
    const direct = await uploadToSlack(apiUrl, jar, onUploadProgress, {
      body,
      contentType: headers.get("content-type"),
      method: request.method,
      pathname: url.pathname,
      uploadId,
    });
    if (direct !== null) {
      return direct;
    }
    if (revalidationKey !== null) {
      revalidation.conditional(revalidationKey, headers);
    }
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
    const upstream = new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: apiResponseHeaders(url.pathname, response),
    });
    const forwarded =
      revalidationKey === null
        ? upstream
        : await revalidation.settle(revalidationKey, upstream);
    onResult({
      method: request.method,
      ok: forwarded.ok,
      pathname: url.pathname,
    });
    return cacheKey === null || cache === undefined
      ? forwarded
      : cache.keep(cacheKey, forwarded);
  };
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

export const devTarget = (devUrl: string, requestUrl: string) => {
  const { pathname, search } = new URL(requestUrl);
  const target = new URL(devUrl);
  target.pathname = pathname;
  target.search = search;
  return target.href;
};

const devResponse = async (devUrl: string, request: Request, csp: string) => {
  const response = await net.fetch(devTarget(devUrl, request.url), {
    bypassCustomProtocolHandlers: true,
    headers: request.headers,
  });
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
