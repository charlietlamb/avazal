import { HttpServerRequest } from "@effect/platform";
import { Chunk, Clock, Effect, Either, Redacted, Stream } from "effect";
import { DeliveryTooLarge, SignatureRejected } from "./intake-errors";
import { IntakeLimits } from "./intake-limits";
import type { RawDelivery, Scheme } from "./schemes/scheme";

export const makeDeliveryGuard = Effect.map(
  IntakeLimits,
  ({ deliveryBytes }) => {
    const tooLarge = new DeliveryTooLarge({ limitBytes: deliveryBytes });
    return {
      read: Effect.gen(function* () {
        const request = yield* HttpServerRequest.HttpServerRequest;
        if (Number(request.headers["content-length"]) > deliveryBytes) {
          return yield* tooLarge;
        }
        const chunks = yield* request.stream.pipe(
          Stream.mapAccumEffect(0, (size, chunk) =>
            size + chunk.byteLength > deliveryBytes
              ? Effect.fail(tooLarge)
              : Effect.succeed([size + chunk.byteLength, chunk] as const)
          ),
          Stream.runCollect
        );
        return {
          body: new Uint8Array(Buffer.concat(Chunk.toArray(chunks))),
          headers: request.headers,
        } satisfies RawDelivery;
      }),
      sized: (delivery: RawDelivery) =>
        delivery.body.byteLength > deliveryBytes
          ? Effect.fail(tooLarge)
          : Effect.void,
      signed: (
        delivery: RawDelivery,
        scheme: Scheme,
        secrets: readonly Redacted.Redacted<string>[]
      ) =>
        Effect.flatMap(Clock.currentTimeMillis, (now) =>
          Either.match(scheme(delivery, secrets.map(Redacted.value), now), {
            onLeft: (reason) => Effect.fail(new SignatureRejected({ reason })),
            onRight: ({ deliveryKey }) => Effect.succeed(deliveryKey),
          })
        ),
    };
  }
);
