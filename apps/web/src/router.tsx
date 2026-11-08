import { QueryClientProvider } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { parseChatSearch } from "@/chat/search/parse-chat-search";
import { RouteError } from "@/components/errors/route-error";
import { queryClient } from "@/query-client";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
  let initialLoad = true;
  const router = createRouter({
    routeTree,
    parseSearch: parseChatSearch,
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
