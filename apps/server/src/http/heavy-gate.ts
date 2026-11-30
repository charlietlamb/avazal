import { ErrorResponseSchema } from "@avazal/schema/api/api";
import {
  HttpMiddleware,
  HttpServerRequest,
  HttpServerResponse,
} from "@effect/platform";
import { Effect, Option, Schema } from "effect";
import { type BulkheadOptions, makeBulkhead } from "./bulkhead";

const HEAVY =
  /^(?:POST \/v1\/chat\/workspaces\/[^/]+\/(?:pages|threads)|GET \/v1\/chat\/(?:sidebar|search))$/;

export interface HeavyGateOptions extends BulkheadOptions {
  readonly retryAfterSeconds: number;
}

const HEAVY_GATE: HeavyGateOptions = {
  running: 2,
  queued: 8,
  wait: "4 seconds",
  retryAfterSeconds: 2,
};

const isHeavy = (request: HttpServerRequest.HttpServerRequest) =>
  HEAVY.test(`${request.method} ${request.url.split("?", 1)[0]}`);

export const makeHeavyGate = ({
  retryAfterSeconds,
  ...options
}: HeavyGateOptions = HEAVY_GATE) =>
  Effect.gen(function* () {
    const bounded = yield* makeBulkhead(options);
    const busy = HttpServerResponse.unsafeJson(
      Schema.encodeSync(ErrorResponseSchema)({ error: "Server busy" }),
      {
        status: 503,
        headers: { "retry-after": String(retryAfterSeconds) },
      }
    );
    return HttpMiddleware.make((app) =>
      Effect.flatMap(HttpServerRequest.HttpServerRequest, (request) =>
        isHeavy(request)
          ? Effect.map(
              bounded(app),
              Option.getOrElse(() => busy)
            )
          : app
      )
    );
  });
