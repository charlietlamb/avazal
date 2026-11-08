import type { Server, WebSocketHandler } from "bun";
import { Clock, Effect, Runtime } from "effect";

const HOSTNAME = "127.0.0.1";

export interface FakeServerOptions {
  readonly fetch: (request: Request) => Response | Promise<Response>;
  readonly latencyMs?: (request: Request) => number;
  readonly port: number;
}

export interface SocketServerOptions<SocketData> {
  readonly fetch: (
    request: Request,
    server: Server<SocketData>
  ) => Response | undefined | Promise<Response | undefined>;
  readonly port: number;
  readonly websocket: WebSocketHandler<SocketData>;
}

export const fakeRuntime = Effect.map(Effect.runtime<never>(), (runtime) => ({
  now: () => Runtime.runSync(runtime)(Clock.currentTimeMillis),
  warn: (message: string, cause: unknown) => {
    Runtime.runFork(runtime)(Effect.logWarning(message, cause));
  },
}));

const scopedServer = <SocketData>(start: () => Server<SocketData>) =>
  Effect.acquireRelease(Effect.sync(start), (server) =>
    Effect.promise(() => server.stop(true))
  ).pipe(
    Effect.map((server) => ({ baseUrl: `http://${HOSTNAME}:${server.port}` }))
  );

const delayed =
  (
    latencyMs: (request: Request) => number,
    fetch: FakeServerOptions["fetch"]
  ): FakeServerOptions["fetch"] =>
  async (request) => {
    const millis = latencyMs(request);
    if (millis > 0) {
      await Bun.sleep(millis);
    }
    return fetch(request);
  };

export const serveFake = (options: FakeServerOptions) =>
  scopedServer(() =>
    Bun.serve({
      hostname: HOSTNAME,
      port: options.port,
      fetch:
        options.latencyMs === undefined
          ? options.fetch
          : delayed(options.latencyMs, options.fetch),
    })
  );

export const serveSocketFake = <SocketData>(
  options: SocketServerOptions<SocketData>
) =>
  scopedServer(() =>
    Bun.serve<SocketData>({
      hostname: HOSTNAME,
      port: options.port,
      fetch: options.fetch,
      websocket: options.websocket,
    })
  );
