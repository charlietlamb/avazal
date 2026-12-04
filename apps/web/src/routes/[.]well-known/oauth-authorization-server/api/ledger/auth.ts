import { createFileRoute } from "@tanstack/react-router";
import { proxyToLedger } from "@/lib/server/ledger-proxy";

export const Route = createFileRoute(
  "/.well-known/oauth-authorization-server/api/ledger/auth"
)({
  server: { handlers: { GET: proxyToLedger } },
});
