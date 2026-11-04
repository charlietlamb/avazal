import { Effect, Runtime } from "effect";

type RunEffect<R> = <A, E>(effect: Effect.Effect<A, E, R>) => Promise<A>;

export type ControlHandler<R> = (
  request: Request,
  run: RunEffect<R>
) => Promise<Response>;

export interface RouteInput<R> {
  readonly request: Request;
  readonly run: RunEffect<R>;
  readonly url: URL;
}

export type ControlRoutes<R, C = unknown> = Readonly<
  Record<string, ((input: RouteInput<R> & C) => Promise<unknown>) | undefined>
>;

const notFound = async () => new Response("not found", { status: 404 });

export const routeTable =
  <R, C>(
    routes: ControlRoutes<R, C>,
    context: C,
    fallback: ControlHandler<R> = notFound
  ): ControlHandler<R> =>
  async (request, run) => {
    const url = new URL(request.url);
    const route = routes[`${request.method} ${url.pathname}`];
    return route === undefined
      ? fallback(request, run)
      : Response.json(await route({ ...context, request, run, url }));
  };

export const serveControl = <R>(port: number, handle: ControlHandler<R>) =>
  Effect.gen(function* () {
    const run: RunEffect<R> = Runtime.runPromise(yield* Effect.runtime<R>());
    yield* Effect.acquireRelease(
      Effect.sync(() =>
        Bun.serve({
          hostname: "127.0.0.1",
          port,
          fetch: (request) => handle(request, run),
        })
      ),
      (server) => Effect.promise(() => server.stop(true))
    );
  });
