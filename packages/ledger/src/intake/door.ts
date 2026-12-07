import type { HttpServerRequest } from "@effect/platform";
import type { RequestError } from "@effect/platform/HttpServerError";
import { Context, DateTime, Effect, Layer, Option, Schema } from "effect";
import type { StoreUnavailable } from "../schema/errors";
import { SourceId } from "../schema/ids";
import { SenderNames } from "../sources/generic/sender/sender-names";
import { SourceAdapters } from "../sources/source-adapters";
import { SourceKind } from "../sources/source-kind";
import type { DoorResult } from "./delivery";
import { makeDeliveryGuard } from "./delivery-guard";
import {
  type DeliveryTooLarge,
  type RateLimited,
  type SignatureRejected,
  SourceNotFound,
} from "./intake-errors";
import { DOOR_CHARGE, IntakeRate } from "./intake-rate";
import type { RawDelivery } from "./schemes/scheme";
import { activeSecrets } from "./schemes/signing-secrets";
import { IntakeStore } from "./store/intake-store";

const decoder = new TextDecoder();
const isKind = Schema.is(SourceKind);
const isSourceId = Schema.is(SourceId);

export class Door extends Context.Tag("@avazal/ledger/Door")<
  Door,
  {
    readonly read: Effect.Effect<
      RawDelivery,
      DeliveryTooLarge | RequestError,
      HttpServerRequest.HttpServerRequest
    >;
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
    const guard = yield* makeDeliveryGuard;
    const senders = yield* SenderNames;

    return Door.of({
      read: guard.read,
      receive: (sourceId, delivery) =>
        Effect.gen(function* () {
          yield* guard.sized(delivery);
          if (!isSourceId(sourceId)) {
            return yield* notFound;
          }
          const orgId = yield* found(store.locate(sourceId));
          const source = yield* found(store.source(orgId, sourceId));
          if (!isKind(source.kind)) {
            return yield* notFound;
          }
          const adapter = adapters[source.kind];
          const secrets = activeSecrets(source.secrets, yield* DateTime.now);
          const deliveryKey = yield* guard.signed(
            delivery,
            adapter.scheme,
            secrets.map(({ value }) => value)
          );
          yield* rate.take(orgId, DOOR_CHARGE);
          const result = yield* store.store(orgId, {
            sourceId,
            deliveryKey,
            payload: {
              headers: keptHeaders(delivery, adapter.keptHeaders),
              body: decoder.decode(delivery.body),
            },
          });
          if (
            result._tag === "accepted" &&
            source.kind === "generic" &&
            source.sender === undefined
          ) {
            yield* Effect.forkDaemon(
              senders.name({ orgId, sourceId }, delivery)
            );
          }
          return result;
        }).pipe(
          Effect.annotateLogs({ sourceId }),
          Effect.withSpan("Door.receive", { attributes: { sourceId } })
        ),
    });
  })
);
