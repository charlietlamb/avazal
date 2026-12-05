import { createFileRoute } from "@tanstack/react-router";
import { proxyToLedgerGitHub } from "@/lib/server/ledger-proxy";

export const Route = createFileRoute(
  "/api/ledger/auth/oauth2/callback/github-ledger"
)({
  server: { handlers: { GET: proxyToLedgerGitHub } },
});
