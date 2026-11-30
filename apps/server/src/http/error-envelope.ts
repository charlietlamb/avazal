import { redactUrl } from "@avazal/crypto/log-redaction";
import { ServerError, TRACE_ID_HEADER } from "@avazal/schema/errors";
import {
  HttpMiddleware,
  HttpServerError,
  HttpServerRequest,
  HttpServerResponse,
} from "@effect/platform";
import { Cause, Effect, Option, Random, Schema } from "effect";
import { isTransientFailure } from "./transient-failure";

const TRACE_ID_BYTES = 16;

const encodeServerError = Schema.encodeSync(ServerError);

const randomTraceId = Effect.map(
  Effect.replicateEffect(Random.nextIntBetween(0, 256), TRACE_ID_BYTES),
  (bytes) => bytes.map((byte) => byte.toString(16).padStart(2, "0")).join("")
);

const currentTraceId = Effect.flatMap(
  Effect.option(Effect.currentSpan),
  (span) =>
    Option.match(span, {
      onNone: () => randomTraceId,
      onSome: (current) => Effect.succeed(current.traceId),
    })
);

const serverErrorBody = (traceId: string) =>
  encodeServerError(new ServerError({ traceId }));

const unexpected = (cause: Cause.Cause<unknown>, traceId: string) =>
  Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const transient = isTransientFailure(cause);
    yield* (
      transient
        ? Effect.logWarning("http request unavailable", cause)
        : Effect.logError("http request failed", cause)
    ).pipe(
      Effect.annotateLogs({
        method: request.method,
        url: redactUrl(request.url),
      })
    );
    return yield* HttpServerResponse.json(serverErrorBody(traceId), {
      status: transient ? 503 : 500,
    });
  }).pipe(Effect.orDie);

export const errorEnvelope = HttpMiddleware.make((app) =>
  Effect.gen(function* () {
    const traceId = yield* currentTraceId;
    const response = yield* app.pipe(
      Effect.catchAllCause((cause) =>
        Effect.flatMap(HttpServerError.causeResponse(cause), ([fallback]) =>
          fallback.status === 500
            ? unexpected(cause, traceId)
            : Effect.succeed(fallback)
        )
      ),
      Effect.annotateLogs({ traceId })
    );
    return HttpServerResponse.setHeader(response, TRACE_ID_HEADER, traceId);
  })
);

export const unhandledResponse = (error: unknown) =>
  Effect.gen(function* () {
    const traceId = yield* randomTraceId;
    yield* Effect.logError("unhandled request error", Cause.die(error)).pipe(
      Effect.annotateLogs({ traceId })
    );
    return Response.json(serverErrorBody(traceId), {
      status: 500,
      headers: { [TRACE_ID_HEADER]: traceId },
    });
  });
