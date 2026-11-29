import { ErrorResponseSchema } from "@avazal/schema/api/api";
import {
  type HttpApp,
  HttpMiddleware,
  HttpServerRequest,
  HttpServerResponse,
} from "@effect/platform";
import { type Duration, Effect, Option, Schema } from "effect";

const HEAVY =
  /^(?:POST \/v1\/chat\/workspaces\/[^/]+\/(?:pages|threads)|GET \/v1\/chat\/(?:sidebar|search))$/;

export interface HeavyGateOptions {
  readonly queued: number;
  readonly retryAfterSeconds: number;
  readonly running: number;
  readonly wait: Duration.DurationInput;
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
  queued,
  retryAfterSeconds,
  running,
  wait,
}: HeavyGateOptions = HEAVY_GATE) =>
  Effect.gen(function* () {
    const slots = yield* Effect.makeSemaphore(running);
    const admissions = yield* Effect.makeSemaphore(running + queued);
    const busy = HttpServerResponse.unsafeJson(
      Schema.encodeSync(ErrorResponseSchema)({ error: "Server busy" }),
      {
        status: 503,
        headers: { "retry-after": String(retryAfterSeconds) },
      }
    );
    const bounded = <E, R>(app: HttpApp.Default<E, R>) =>
      Effect.uninterruptibleMask((restore) =>
        Effect.flatMap(
          Effect.timeoutOption(Effect.interruptible(slots.take(1)), wait),
          Option.match({
            onNone: () => Effect.succeed(busy),
            onSome: () => Effect.ensuring(restore(app), slots.release(1)),
          })
        )
      ).pipe(
        admissions.withPermitsIfAvailable(1),
        Effect.map(Option.getOrElse(() => busy))
      );
    return HttpMiddleware.make((app) =>
      Effect.flatMap(HttpServerRequest.HttpServerRequest, (request) =>
        isHeavy(request) ? bounded(app) : app
      )
    );
  });
