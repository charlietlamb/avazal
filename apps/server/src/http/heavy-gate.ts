import { ErrorResponseSchema } from "@avazal/schema/api/api";
import {
  HttpMiddleware,
  HttpServerRequest,
  HttpServerResponse,
} from "@effect/platform";
import { Effect, Option, Schema } from "effect";
import { type BulkheadOptions, makeBulkhead } from "./bulkhead";

export interface HeavyGateOptions extends BulkheadOptions {
  readonly retryAfterSeconds: number;
  readonly routes: RegExp;
}

export const HEAVY_READS: HeavyGateOptions = {
  routes:
    /^(?:POST \/v1\/chat\/workspaces\/[^/]+\/(?:pages|threads)|GET \/v1\/chat\/(?:sidebar|search))$/,
  running: 2,
  queued: 8,
  wait: "4 seconds",
  retryAfterSeconds: 2,
};

export const DIRECTORY_READS: HeavyGateOptions = {
  routes:
    /^GET \/v1\/chat\/(?:workspaces\/[^/]+\/(?:members|usergroups)|conversations\/[^/]+\/members)$/,
  running: 2,
  queued: 24,
  wait: "10 seconds",
  retryAfterSeconds: 2,
};

const busyResponse = (retryAfterSeconds: number) =>
  HttpServerResponse.unsafeJson(
    Schema.encodeSync(ErrorResponseSchema)({ error: "Server busy" }),
    {
      status: 503,
      headers: { "retry-after": String(retryAfterSeconds) },
    }
  );

export const makeHeavyGate = (
  gates: readonly HeavyGateOptions[] = [HEAVY_READS, DIRECTORY_READS]
) =>
  Effect.gen(function* () {
    const bounded = yield* Effect.forEach(
      gates,
      ({ routes, retryAfterSeconds, ...options }) =>
        Effect.map(makeBulkhead(options), (bulkhead) => ({
          routes,
          bulkhead,
          busy: busyResponse(retryAfterSeconds),
        }))
    );
    return HttpMiddleware.make((app) =>
      Effect.flatMap(HttpServerRequest.HttpServerRequest, (request) => {
        const route = `${request.method} ${request.url.split("?", 1)[0]}`;
        const gate = bounded.find(({ routes }) => routes.test(route));
        return gate === undefined
          ? app
          : Effect.map(
              gate.bulkhead(app),
              Option.getOrElse(() => gate.busy)
            );
      })
    );
  });
