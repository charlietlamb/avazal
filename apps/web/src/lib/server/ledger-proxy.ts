import { LEDGER_AUTH_PATH, LEDGER_PATH } from "@/oauth/ledger-auth-path";
import { forward, type Upstream } from "./proxy";

const issuer: Upstream = {
  authBasePath: LEDGER_AUTH_PATH,
  setting: "LEDGER_API_ORIGIN",
  url: () => process.env.LEDGER_API_ORIGIN ?? "",
};

const api: Upstream = {
  ...issuer,
  path: (pathname) => pathname.slice(LEDGER_PATH.length),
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

export const ledgerProxyHandlers = {
  GET: proxyToLedger,
  POST: proxyToLedger,
};

export const ledgerApiProxyHandlers = {
  POST: proxyToLedgerApi,
};
