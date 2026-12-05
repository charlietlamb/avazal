import { createFileRoute } from "@tanstack/react-router";
import { proxyToLedgerSetup } from "@/lib/server/ledger-proxy";

export const Route = createFileRoute(
  "/api/ledger/auth/oauth2/callback/github-ledger"
)({
  server: { handlers: { GET: proxyToLedgerSetup } },
});
