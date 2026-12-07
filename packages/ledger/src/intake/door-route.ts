import { HttpRouter, HttpServerResponse } from "@effect/platform";
import { Effect, Schema } from "effect";
import { Door } from "./door";
import { logRefused, logResult } from "./door-logs";

export const DOOR_PATH = "/webhooks/in/:sourceId";

const Params = Schema.Struct({ sourceId: Schema.String });

export const refusal = (status: number, body: object, headers = {}) =>
  HttpServerResponse.unsafeJson(body, { status, headers });

export const badRequest = () =>
  Effect.succeed(refusal(400, { error: "bad_request" }));

export const doorRefusals = {
  RequestError: badRequest,
  SignatureRejected: (error: { readonly reason: string }) =>
    Effect.succeed(refusal(401, error)),
  DeliveryTooLarge: (error: { readonly limitBytes: number }) =>
    Effect.succeed(refusal(413, error)),
  RateLimited: (error: { readonly retryAfterSeconds: number }) =>
    Effect.succeed(
      refusal(429, error, { "retry-after": String(error.retryAfterSeconds) })
    ),
  StoreUnavailable: (error: { readonly hint: string }) =>
    Effect.succeed(refusal(503, error)),
};

export const doorRoute = Effect.gen(function* () {
  const door = yield* Door;
  const { sourceId } = yield* HttpRouter.schemaPathParams(Params);
  const result = yield* Effect.flatMap(door.read, (raw) =>
    door.receive(sourceId, raw)
  ).pipe(
    Effect.tap(logResult),
    Effect.tapError(logRefused),
    Effect.annotateLogs({ sourceId })
  );
  return HttpServerResponse.unsafeJson(
    result._tag === "dropped" ? {} : { deliveryId: result.deliveryId },
    { status: 202 }
  );
}).pipe(
  Effect.catchTags({
    ...doorRefusals,
    ParseError: () => Effect.succeed(refusal(404, { error: "not_found" })),
    SourceNotFound: (error) => Effect.succeed(refusal(404, error)),
  })
);
