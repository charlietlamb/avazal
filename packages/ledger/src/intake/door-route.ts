import {
  HttpRouter,
  HttpServerRequest,
  HttpServerResponse,
} from "@effect/platform";
import { Effect, Schema } from "effect";
import { Door } from "./door";

export const DOOR_PATH = "/webhooks/in/:sourceId";

const Params = Schema.Struct({ sourceId: Schema.String });

const failure = (status: number, body: object, headers = {}) =>
  HttpServerResponse.unsafeJson(body, { status, headers });

export const doorRoute = Effect.gen(function* () {
  const door = yield* Door;
  const request = yield* HttpServerRequest.HttpServerRequest;
  const { sourceId } = yield* HttpRouter.schemaPathParams(Params);
  const body = new Uint8Array(yield* request.arrayBuffer);
  const result = yield* door.receive(sourceId, {
    body,
    headers: request.headers,
  });
  return HttpServerResponse.unsafeJson(
    result._tag === "dropped" ? {} : { deliveryId: result.deliveryId },
    { status: 202 }
  );
}).pipe(
  Effect.catchTags({
    ParseError: () => Effect.succeed(failure(404, { error: "not_found" })),
    RequestError: () => Effect.succeed(failure(400, { error: "bad_request" })),
    SourceNotFound: (error) => Effect.succeed(failure(404, error)),
    SignatureRejected: (error) => Effect.succeed(failure(401, error)),
    DeliveryTooLarge: (error) => Effect.succeed(failure(413, error)),
    RateLimited: (error) =>
      Effect.succeed(
        failure(429, error, {
          "retry-after": String(error.retryAfterSeconds),
        })
      ),
    StoreUnavailable: (error) => Effect.succeed(failure(503, error)),
  })
);
