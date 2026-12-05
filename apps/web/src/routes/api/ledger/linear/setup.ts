import { createFileRoute } from "@tanstack/react-router";
import { proxyToLedgerLinear } from "@/lib/server/ledger-proxy";

export const Route = createFileRoute("/api/ledger/linear/setup")({
  server: { handlers: { GET: proxyToLedgerLinear } },
});
