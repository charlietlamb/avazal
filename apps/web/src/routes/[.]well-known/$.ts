import { createFileRoute } from "@tanstack/react-router";
import { apiProxyHandlers } from "@/lib/server/proxy";

export const Route = createFileRoute("/.well-known/$")({
  server: { handlers: apiProxyHandlers },
});
