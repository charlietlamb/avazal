import { createFileRoute } from "@tanstack/react-router";
import { proxyToLedgerLinear } from "@/lib/server/ledger-proxy";

export const Route = createFileRoute(
  "/api/ledger/auth/oauth2/callback/linear-ledger"
)({
  server: { handlers: { GET: proxyToLedgerLinear } },
});
