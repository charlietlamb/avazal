import { Clock, Effect, Either, Redacted } from "effect";
import { DeliveryTooLarge, SignatureRejected } from "./intake-errors";
import { IntakeLimits } from "./intake-limits";
import type { RawDelivery, Scheme } from "./schemes/scheme";

export const makeDeliveryGuard = Effect.map(
  IntakeLimits,
  ({ deliveryBytes }) => {
    const declared = (bytes: number) =>
      bytes > deliveryBytes
        ? Effect.fail(new DeliveryTooLarge({ limitBytes: deliveryBytes }))
        : Effect.void;
    return {
      declared,
      sized: (delivery: RawDelivery) => declared(delivery.body.byteLength),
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
