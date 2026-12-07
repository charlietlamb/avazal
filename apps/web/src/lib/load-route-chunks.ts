import type { AnyRouter } from "@tanstack/react-router";

export const loadRouteChunks = (router: AnyRouter, pathname: string) => {
  const [routes] = router.getMatchedRoutes(pathname);
  for (const route of routes) {
    router.loadRouteChunk(route)?.catch(() => undefined);
  }
};
