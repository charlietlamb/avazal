import { createFileRoute } from "@tanstack/react-router";
import { ledgerApiProxyHandlers } from "@/lib/server/ledger-proxy";

export const Route = createFileRoute("/api/ledger/v1/$")({
  server: { handlers: ledgerApiProxyHandlers },
});
