import { Context, Effect, Layer } from "effect";
import type { Fetch } from "../http/server-busy";
import { routeOf } from "./route-label";

const HEADER_MS_BOUNDS = [5, 20, 50, 100, 250, 500, 1000, 2500, 5000, 10_000];

interface RouteStats {
  readonly headerMs: number[];
  requests: number;
  readonly statuses: Map<number, number>;
}

export const summarizeRoutes = (routes: ReadonlyMap<string, RouteStats>) => ({
  requests: [...routes.values()].reduce(
    (sum, stats) => sum + stats.requests,
    0
  ),
  busiestRoutes: [...routes]
    .filter(([, stats]) => stats.requests > 0)
    .sort(([, a], [, b]) => b.requests - a.requests)
    .slice(0, 8)
    .map(([route, stats]) => `${route}=${stats.requests}`)
    .join(", "),
  routeHeaderMsBounds: HEADER_MS_BOUNDS,
  routeStats: [...routes].map(([route, { requests, statuses, headerMs }]) => ({
    route,
    requests,
    responses: [...statuses.values()].reduce((sum, count) => sum + count, 0),
    statuses: [...statuses],
    headerMs,
  })),
});

interface RouteTallyShape {
  readonly drain: Effect.Effect<ReadonlyMap<string, RouteStats>>;
  readonly measure: (
    fetch: Fetch,
    onError: (error: unknown) => Response
  ) => Fetch;
}

export class RouteTally extends Context.Tag("@avazal/server/RouteTally")<
  RouteTally,
  RouteTallyShape
>() {}

export const RouteTallyLive = Layer.sync(RouteTally, () => {
  let routes = new Map<string, RouteStats>();
  const statsFor = (route: string) => {
    const existing = routes.get(route);
    if (existing !== undefined) {
      return existing;
    }
    const stats: RouteStats = {
      requests: 0,
      statuses: new Map(),
      headerMs: Array.from({ length: HEADER_MS_BOUNDS.length + 1 }, () => 0),
    };
    routes.set(route, stats);
    return stats;
  };
  return RouteTally.of({
    measure: (fetch, onError) => async (request) => {
      const start = performance.now();
      const route = routeOf(request.method, new URL(request.url).pathname);
      statsFor(route).requests += 1;

      let response: Response;
      try {
        response = await fetch(request);
      } catch (error) {
        response = onError(error);
      }

      const elapsed = performance.now() - start;
      const stats = statsFor(route);
      const index = HEADER_MS_BOUNDS.findIndex((bound) => elapsed <= bound);
      const bucket = index === -1 ? HEADER_MS_BOUNDS.length : index;
      stats.headerMs[bucket] = (stats.headerMs[bucket] ?? 0) + 1;
      const { status } = response;
      stats.statuses.set(status, (stats.statuses.get(status) ?? 0) + 1);
      return response;
    },
    drain: Effect.sync(() => {
      const drained = routes;
      routes = new Map();
      return drained;
    }),
  });
});
