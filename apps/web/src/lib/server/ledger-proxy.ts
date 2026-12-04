import { LEDGER_AUTH_PATH } from "@/oauth/ledger-auth-path";
import { forward } from "./proxy";

const ledger = {
  authBasePath: LEDGER_AUTH_PATH,
  setting: "LEDGER_API_ORIGIN",
  url: () => process.env.LEDGER_API_ORIGIN ?? "",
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

export const proxyToLedger = ({ request }: { request: Request }) =>
  forward(ledger, request).then(withoutCookies);

export const ledgerProxyHandlers = {
  GET: proxyToLedger,
  POST: proxyToLedger,
};
