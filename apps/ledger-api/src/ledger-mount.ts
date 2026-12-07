import { MCP_PATH } from "@avazal/ledger/api/endpoints";
import { OPENAPI_PATH } from "@avazal/ledger/api/operation";
import {
  AUTH_SERVER_METADATA_PATH,
  LEDGER_PATH,
  RESOURCE_METADATA_PATH,
} from "./config";

type Handler = (request: Request) => Promise<Response>;

const LEGACY_PATH = "/ledger";
const OPERATION = /^\/v1\/[a-z_]+\.[A-Za-z_]+$/;
const WEBHOOK = /^\/webhooks\/in\/[^/]+$/;
const LEGACY_WEBHOOK =
  /^\/(?:github\/events|linear\/events|webhooks\/slack\/events|webhooks\/in\/[^/]+)$/;
const EXACT: ReadonlySet<string> = new Set([
  MCP_PATH,
  OPENAPI_PATH,
  RESOURCE_METADATA_PATH,
  AUTH_SERVER_METADATA_PATH,
  "/github/events",
  "/linear/events",
  "/slack/events",
]);

const servesLedger = (pathname: string) =>
  EXACT.has(pathname) ||
  OPERATION.test(pathname) ||
  WEBHOOK.test(pathname) ||
  pathname.startsWith(`${LEDGER_PATH}/`);

const routeLegacy = (request: Request, url: URL, handle: Handler) => {
  const path = url.pathname.slice(LEGACY_PATH.length);
  if (request.method === "GET" || request.method === "HEAD") {
    return Promise.resolve(
      new Response(null, {
        status: 308,
        headers: { location: `${path}${url.search}` },
      })
    );
  }
  if (request.method === "POST" && LEGACY_WEBHOOK.test(path)) {
    return handle(new Request(new URL(`${path}${url.search}`, url), request));
  }
};

export const routeLedger =
  (handle: Handler) =>
  (request: Request): Promise<Response> | undefined => {
    const url = new URL(request.url);
    if (url.pathname.startsWith(`${LEGACY_PATH}/`)) {
      return routeLegacy(request, url, handle);
    }
    return servesLedger(url.pathname) ? handle(request) : undefined;
  };
