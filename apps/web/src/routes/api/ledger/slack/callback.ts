import { createFileRoute } from "@tanstack/react-router";
import { proxyToLedgerSetup } from "@/lib/server/ledger-proxy";

export const Route = createFileRoute("/api/ledger/slack/callback")({
  server: { handlers: { GET: proxyToLedgerSetup } },
});
