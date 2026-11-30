import { Context, Effect, Layer } from "effect";

const MAX_ROUTES = 200;
const OVERFLOW = "other";
const ID_SEGMENT =
  /^(?:[a-z]{2,8}_[a-z0-9]{6,}|[A-Z][A-Z0-9]{8,}|[0-9a-f-]{16,}|\d+)$/;

export const routeOf = (method: string, pathname: string) =>
  `${method} ${pathname
    .split("/")
    .map((segment) => (ID_SEGMENT.test(segment) ? ":id" : segment))
    .join("/")}`;

export const busiestRoutes = (
  counts: ReadonlyMap<string, number>,
  limit: number
) =>
  [...counts]
    .toSorted(([, a], [, b]) => b - a)
    .slice(0, limit)
    .map(([route, count]) => `${route}=${count}`)
    .join(", ");

interface RouteTallyShape {
  readonly drain: Effect.Effect<ReadonlyMap<string, number>>;
  readonly record: (request: Request) => void;
}

export class RouteTally extends Context.Tag("@avazal/server/RouteTally")<
  RouteTally,
  RouteTallyShape
>() {}

export const RouteTallyLive = Layer.sync(RouteTally, () => {
  let counts = new Map<string, number>();
  return RouteTally.of({
    record: (request) => {
      const route = routeOf(request.method, new URL(request.url).pathname);
      const key =
        counts.has(route) || counts.size < MAX_ROUTES ? route : OVERFLOW;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    },
    drain: Effect.sync(() => {
      const drained = counts;
      counts = new Map();
      return drained;
    }),
  });
});
