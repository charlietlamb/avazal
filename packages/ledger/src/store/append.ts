import { KeyDestroyed } from "@avazal/crypto/errors";
import { Clock, Effect, Option, Schema } from "effect";
import type { MappedDelivery } from "../intake/store/delivery-output";
import { isBatchControl } from "../intake/versions/batch-control";
import type { RejectReason, WriteItem } from "../schema/events-write";
import { LedgerEvent } from "../schema/ledger-event";
import type { Outcome, Stored } from "./append-outcomes";
import { type Appended, appendEvents } from "./append-repository";
import type { AppendItem, AppendRequest } from "./append-request";
import { channelGeneration } from "./channel-key-scope";
import type { LedgerDb } from "./ledger-db";
import { isFuture, type PreparedEvent, prepareEvent } from "./prepare-event";
import { searchKeys } from "./search-keys";
import { storeCall } from "./store-call";

const decodeEvent = Schema.decodeUnknown(LedgerEvent);

const refusalOf = (
  item: AppendItem,
  receivedAt: Date
): RejectReason | undefined => {
  if (isBatchControl(item.event.type)) {
    return "reserved";
  }
  return isFuture(item, receivedAt) ? "future" : undefined;
};

const storedEvent = (
  orgId: string,
  sourceId: string,
  item: AppendItem,
  prepared: PreparedEvent,
  stored: Stored,
  unseen: ReadonlySet<string>
) =>
  decodeEvent({
    id: prepared.id,
    seq: stored.seq,
    organizationId: orgId,
    sourceId,
    logicalId: prepared.logicalId,
    type: item.event.type,
    subject: item.event.subject,
    title: item.event.title,
    occurredAt: stored.occurredAt.toISOString(),
    receivedAt: stored.receivedAt.toISOString(),
    timeSource: stored.timeSource,
    actor: item.event.actor,
    refs: prepared.refs
      .filter((ref) => !unseen.has(ref.target))
      .map((ref) => ({
        from: ref.from,
        to: ref.to,
        rel: ref.rel,
        tier: item.refTier,
        basis: item.basis,
      })),
    text: item.event.text,
    url: item.event.url,
    data: item.event.data,
  }).pipe(Effect.orDie);

const writeItemOf = (
  orgId: string,
  sourceId: string,
  item: AppendItem,
  prepared: PreparedEvent,
  outcome: Outcome,
  appended: Appended
): Effect.Effect<WriteItem> => {
  if (outcome._tag === "rejected") {
    return Effect.succeed({ _tag: "rejected", reason: outcome.reason });
  }
  const stored = (outcome._tag === "duplicate" && outcome.stored) || {
    ...prepared,
    seq: appended.seqs.get(prepared.id) ?? 0,
  };
  return Effect.map(
    storedEvent(orgId, sourceId, item, prepared, stored, appended.unseen),
    (event) => ({ _tag: outcome._tag, event })
  );
};

export const makeAppend =
  (db: LedgerDb) =>
  (orgId: string, request: AppendRequest, delivery?: MappedDelivery) =>
    Effect.gen(function* () {
      const receivedAt = new Date(yield* Clock.currentTimeMillis);
      const keys = yield* searchKeys(orgId);
      const refusals = request.items.map((item) => refusalOf(item, receivedAt));
      const prepared = yield* Effect.forEach(request.items, (item, index) =>
        Effect.gen(function* () {
          if (refusals[index] !== undefined) {
            return;
          }
          const generation =
            item.target === undefined
              ? undefined
              : Option.getOrUndefined(
                  yield* channelGeneration(
                    db,
                    orgId,
                    request.sourceId,
                    item.target
                  )
                );
          return yield* prepareEvent(
            orgId,
            request.sourceId,
            item,
            receivedAt,
            keys,
            generation
          );
        }).pipe(
          Effect.catchSomeDefect((defect) =>
            defect instanceof KeyDestroyed
              ? Option.some(
                  Effect.sync(() => {
                    refusals[index] = "erased";
                    return;
                  })
                )
              : Option.none()
          )
        )
      );
      const timely = prepared.filter((event) => event !== undefined);
      const appended = yield* storeCall(() =>
        appendEvents(
          db,
          orgId,
          request.sourceId,
          request.mode,
          timely,
          receivedAt,
          delivery && {
            ...delivery,
            reason: refusals.find((reason) => reason !== undefined),
            slots: delivery.slots.filter(
              (_, index) => prepared[index] !== undefined
            ),
          }
        )
      );
      const outcomes = appended.outcomes.values();
      return yield* Effect.forEach(request.items, (item, index) => {
        const event = prepared[index];
        const outcome = event && outcomes.next().value;
        return event === undefined || outcome === undefined
          ? Effect.succeed<WriteItem>({
              _tag: "rejected",
              reason: refusals[index] ?? "future",
            })
          : writeItemOf(
              orgId,
              request.sourceId,
              item,
              event,
              outcome,
              appended
            );
      });
    });
