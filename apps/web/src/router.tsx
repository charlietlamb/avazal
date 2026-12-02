import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter } from "@tanstack/react-router";
import { parseChatSearch } from "@/chat/search/parse-chat-search";
import { RouteError } from "@/components/errors/route-error";
import { warmSession } from "@/lib/auth/get-session";
import { registerPaneRouters } from "@/panes/pane-routers";
import { syncMainThreads } from "@/panes/pane-store";
import { queryClient } from "@/query-client";
import { routeTree } from "./routeTree.gen";

/* Each split pane runs the app's own routes on a private in-memory history. */
const createPaneRouter = (href: string) =>
  createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [href] }),
    parseSearch: parseChatSearch,
    context: { isInitialLoad: () => false },
    defaultErrorComponent: RouteError,
    defaultPreload: "intent",
    defaultPreloadStaleTime: 0,
  });

export function getRouter() {
  warmSession();
  let initialLoad = true;
  const router = createRouter({
    routeTree,
    parseSearch: parseChatSearch,
    trailingSlash: "preserve",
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
    syncMainThreads(router.state.location.href);
  });
  registerPaneRouters(router, createPaneRouter);
  return router;
}
