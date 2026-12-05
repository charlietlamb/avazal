import { createFileRoute } from "@tanstack/react-router";
import { proxyToLedgerGitHub } from "@/lib/server/ledger-proxy";

export const Route = createFileRoute("/api/ledger/github/callback")({
  server: { handlers: { GET: proxyToLedgerGitHub } },
});
