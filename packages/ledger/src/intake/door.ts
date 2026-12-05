import {
  Clock,
  Context,
  DateTime,
  Effect,
  Either,
  Layer,
  Option,
  Redacted,
  Schema,
} from "effect";
import type { StoreUnavailable } from "../schema/errors";
import { SourceId } from "../schema/ids";
import { SourceAdapters } from "../sources/source-adapters";
import { SourceKind } from "../sources/source-kind";
import type { DoorResult } from "./delivery";
import {
  DeliveryTooLarge,
  type RateLimited,
  SignatureRejected,
  SourceNotFound,
} from "./intake-errors";
import { IntakeLimits } from "./intake-limits";
import { DOOR_CHARGE, IntakeRate } from "./intake-rate";
import type { RawDelivery } from "./schemes/scheme";
import { activeSecrets } from "./schemes/signing-secrets";
import { IntakeStore } from "./store/intake-store";

const decoder = new TextDecoder();
const isKind = Schema.is(SourceKind);

export class Door extends Context.Tag("@avazal/ledger/Door")<
  Door,
  {
    readonly receive: (
      sourceId: string,
      delivery: RawDelivery
    ) => Effect.Effect<
      DoorResult,
      | SourceNotFound
      | SignatureRejected
      | DeliveryTooLarge
      | RateLimited
      | StoreUnavailable
    >;
  }
>() {}

const keptHeaders = (delivery: RawDelivery, names: readonly string[]) =>
  Object.fromEntries(
    names.flatMap((name) => {
      const value = delivery.headers[name];
      return value === undefined ? [] : [[name, value]];
    })
  );

const notFound = new SourceNotFound({
  hint: "Check the source id in the webhook URL",
});

const found = <A, E, R>(lookup: Effect.Effect<Option.Option<A>, E, R>) =>
  Effect.flatMap(
    lookup,
    Option.match({
      onNone: () => Effect.fail(notFound),
      onSome: Effect.succeed,
    })
  );

export const DoorLive = Layer.effect(
  Door,
  Effect.gen(function* () {
    const store = yield* IntakeStore;
    const adapters = yield* SourceAdapters;
    const rate = yield* IntakeRate;
    const { deliveryBytes } = yield* IntakeLimits;

    return Door.of({
      receive: (sourceId, delivery) =>
        Effect.gen(function* () {
          if (delivery.body.byteLength > deliveryBytes) {
            return yield* new DeliveryTooLarge({ limitBytes: deliveryBytes });
          }
          const orgId = yield* found(store.locate(sourceId));
          const source = yield* found(store.source(orgId, sourceId));
          if (!isKind(source.kind)) {
            return yield* notFound;
          }
          const adapter = adapters[source.kind];
          const now = yield* Clock.currentTimeMillis;
          const secrets = activeSecrets(
            source.secrets,
            DateTime.unsafeMake(now)
          ).map((secret) => Redacted.value(secret.value));
          const verified = adapter.scheme(delivery, secrets, now);
          if (Either.isLeft(verified)) {
            return yield* new SignatureRejected({ reason: verified.left });
          }
          yield* rate.take(orgId, DOOR_CHARGE);
          return yield* store.store(orgId, {
            sourceId: SourceId.make(sourceId),
            deliveryKey: verified.right.deliveryKey,
            payload: {
              headers: keptHeaders(delivery, adapter.keptHeaders),
              body: decoder.decode(delivery.body),
            },
          });
        }).pipe(
          Effect.annotateLogs({ sourceId }),
          Effect.withSpan("Door.receive", { attributes: { sourceId } })
        ),
    });
  })
);
