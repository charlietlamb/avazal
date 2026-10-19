import { createFileRoute } from "@tanstack/react-router";
import { proxyToServer } from "@/lib/server/proxy";

export const Route = createFileRoute("/v1/$")({
  server: {
    handlers: {
      GET: proxyToServer,
      POST: proxyToServer,
      PUT: proxyToServer,
      DELETE: proxyToServer,
    },
  },
});
