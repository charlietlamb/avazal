import { QueryClientProvider } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { RouteError } from "@/components/errors/route-error";
import { queryClient } from "@/lib/query-client";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
  let initialLoad = true;
  const router = createRouter({
    routeTree,
    context: { isInitialLoad: () => initialLoad },
    defaultErrorComponent: RouteError,
    defaultPreload: "intent",
    defaultPreloadStaleTime: 0,
    Wrap: ({ children }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  });
  router.subscribe("onResolved", () => {
    initialLoad = false;
  });
  return router;
}
