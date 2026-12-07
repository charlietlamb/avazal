import { QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRouter,
  lazyRouteComponent,
} from "@tanstack/react-router";
import { parseChatSearch } from "@/chat/search/parse-chat-search";
import { warmSession } from "@/lib/auth/get-session";
import { loadRouteChunks } from "@/lib/load-route-chunks";
import { demoSite } from "@/lib/site/demo-site";
import { registerPaneRouters } from "@/panes/pane-routers";
import { syncMainThreads } from "@/panes/pane-store";
import { queryClient } from "@/query-client";
import { routeTree } from "./routeTree.gen";

const RouteError = lazyRouteComponent(
  () => import("@/components/errors/route-error"),
  "RouteError"
);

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
  if (!demoSite) {
    warmSession();
  }
  let initialLoad = true;
  const router = createRouter({
    routeTree,
    parseSearch: parseChatSearch,
    trailingSlash: "preserve",
    context: { isInitialLoad: () => initialLoad },
    defaultErrorComponent: RouteError,
    defaultPreload: "intent",
    defaultPreloadStaleTime: 0,
    defaultPendingMinMs: 0,
    Wrap: ({ children }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  });
  router.subscribe("onResolved", () => {
    initialLoad = false;
    syncMainThreads(router.state.location.href);
  });
  registerPaneRouters(router, createPaneRouter);
  if (typeof window !== "undefined") {
    loadRouteChunks(router, window.location.pathname);
  }
  return router;
}
