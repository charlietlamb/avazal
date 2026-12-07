import { bearerToken } from "@avazal/ledger/api/bearer-token";
import { LEDGER_API_URL } from "@avazal/ledger/api/endpoints";
import { SITE_ORIGIN } from "@avazal/schema/public/endpoints";
import { LEDGER_AUTH_PATH, LEDGER_PATH } from "@/oauth/ledger-auth-path";
import { forward, type Upstream } from "./proxy";

const MAX_BODY_BYTES = 1_048_576;

const issuer: Upstream = {
  authBasePath: LEDGER_AUTH_PATH,
  setting: "LEDGER_API_URL",
  url: () => new URL(process.env.LEDGER_API_URL ?? LEDGER_API_URL).origin,
};

const trustedOrigins = () =>
  process.env.AUTH_TRUSTED_ORIGINS?.split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0 && origin !== "null") ?? [
    SITE_ORIGIN,
  ];

const api: Upstream = {
  ...issuer,
  maxBodyBytes: MAX_BODY_BYTES,
  path: (pathname) => pathname.slice(LEDGER_PATH.length),
  sessionWrites: {
    trustedOrigins,
    usesSession: (headers) =>
      headers.has("cookie") && bearerToken(headers) === undefined,
  },
};

const withoutCookies = (response: Response) => {
  const headers = new Headers(response.headers);
  headers.delete("set-cookie");
  return new Response(response.body, {
    headers,
    status: response.status,
    statusText: response.statusText,
  });
};

const proxyTo =
  (upstream: Upstream) =>
  ({ request }: { request: Request }) =>
    forward(upstream, request).then(withoutCookies);

export const proxyToLedger = proxyTo(issuer);
export const proxyToLedgerApi = proxyTo(api);

export const proxyToLedgerSetup = ({ request }: { request: Request }) =>
  forward(issuer, request);

export const proxyToLedgerLinear = ({ request }: { request: Request }) =>
  forward(issuer, request);

const notAllowed = (allow: string) => () =>
  new Response("Method not allowed", { headers: { allow }, status: 405 });

export const ledgerProxyHandlers = {
  GET: proxyToLedger,
  POST: proxyToLedger,
  OPTIONS: notAllowed("GET, POST"),
};

const postOnly = notAllowed("POST");

export const ledgerApiProxyHandlers = {
  GET: postOnly,
  POST: proxyToLedgerApi,
  PUT: postOnly,
  PATCH: postOnly,
  DELETE: postOnly,
  OPTIONS: postOnly,
};
