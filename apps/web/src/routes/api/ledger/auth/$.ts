import { createFileRoute } from "@tanstack/react-router";
import { ledgerProxyHandlers } from "@/lib/server/ledger-proxy";

export const Route = createFileRoute("/api/ledger/auth/$")({
  server: { handlers: ledgerProxyHandlers },
});
