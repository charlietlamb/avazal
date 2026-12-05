import { KeyDestroyed } from "@avazal/crypto/errors";
import {
  Clock,
  DateTime,
  Duration,
  Effect,
  Layer,
  Option,
  Random,
} from "effect";
import { LedgerDatabase } from "../../db/ledger-database";
import { SourceId } from "../../schema/ids";
import {
  channelGeneration,
  channelKeyScope,
} from "../../store/channel-key-scope";
import { hashedId } from "../../store/event-version";
import { storeCall } from "../../store/store-call";
import { makeStoreMethods } from "../../store/store-methods";
import type { DoorResult } from "../delivery";
import { SourceQuotaReached } from "../intake-errors";
import { IntakeLimits } from "../intake-limits";
import {
  claimDeliveries,
  deferDelivery,
  finishDelivery,
  readSlots,
} from "./delivery-claims";
import { listDeliveries } from "./delivery-listing";
import { openPayload, sealPayload } from "./delivery-payload";
import { insertDelivery } from "./delivery-repository";
import { IntakeStore } from "./intake-store";
import { readLastEvents } from "./last-events";
import { remapSource, updateSourceReplaying } from "./remap-repository";
import { rotateStoredSecret } from "./source-admin-repository";
import {
  insertSource,
  listSources,
  locateSource,
  readSource,
} from "./source-repository";

const SOURCE_ID_LENGTH = 20;

const now = Effect.map(Clock.currentTimeMillis, (millis) => new Date(millis));

const token = Effect.map(Random.next, (value) =>
  value.toString(36).slice(2).padEnd(12, "0")
);

export const IntakeStoreLive = Layer.effect(
  IntakeStore,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const limits = yield* IntakeLimits;
    const { forOrg, services } = yield* makeStoreMethods("IntakeStore");
    const ago = (at: Date, span: Duration.Duration) =>
      new Date(at.getTime() - Duration.toMillis(span));

    return IntakeStore.of({
      locate: (sourceId) =>
        locateSource(db, sourceId).pipe(Effect.withSpan("IntakeStore.locate")),

      source: (orgId, sourceId) =>
        forOrg("source", orgId)(readSource(db, orgId, sourceId)),

      createSource: (orgId, source) =>
        forOrg(
          "createSource",
          orgId
        )(
          Effect.gen(function* () {
            const at = yield* now;
            const id = SourceId.make(
              hashedId(
                "src",
                orgId,
                source.name,
                at.getTime(),
                yield* token
              ).slice(0, "src_".length + SOURCE_ID_LENGTH)
            );
            const quota = {
              perOrg: limits.sourcesPerOrg,
              perKeyPerDay: limits.sourcesPerKeyPerDay,
              since: ago(at, Duration.days(1)),
            };
            const created = yield* insertSource(
              db,
              orgId,
              id,
              source,
              quota,
              at
            );
            return created
              ? id
              : yield* new SourceQuotaReached({
                  hint: `An org has at most ${limits.sourcesPerOrg} sources, and a key creates at most ${limits.sourcesPerKeyPerDay} a day`,
                });
          })
        ),

      sources: (orgId) => forOrg("sources", orgId)(listSources(db, orgId)),

      lastEvents: (orgId, sourceIds) =>
        forOrg("lastEvents", orgId)(readLastEvents(db, orgId, sourceIds)),

      updateSource: (orgId, sourceId, patch) =>
        forOrg(
          "updateSource",
          orgId
        )(
          Effect.gen(function* () {
            const at = yield* now;
            const batchId = hashedId(
              "bat",
              orgId,
              sourceId,
              patch.mapping ?? null,
              at.getTime()
            );
            const updated = yield* storeCall(() =>
              updateSourceReplaying(db, { at, batchId, orgId, sourceId, patch })
            );
            return updated;
          })
        ),

      rotateSecret: (orgId, sourceId, fresh) =>
        forOrg(
          "rotateSecret",
          orgId
        )(
          Effect.flatMap(now, (at) =>
            rotateStoredSecret(
              db,
              orgId,
              sourceId,
              fresh,
              DateTime.unsafeFromDate(at)
            )
          )
        ),

      deliveries: (orgId, sourceId, query) =>
        forOrg("deliveries", orgId)(listDeliveries(db, orgId, sourceId, query)),

      store: (orgId, delivery) =>
        forOrg(
          "store",
          orgId
        )(
          Effect.gen(function* () {
            const receivedAt = yield* now;
            const deliveryId = hashedId(
              "dlv",
              orgId,
              delivery.sourceId,
              delivery.deliveryKey,
              receivedAt.getTime()
            );
            const targetGeneration =
              delivery.targetGeneration ??
              (delivery.target === undefined
                ? undefined
                : Option.getOrUndefined(
                    yield* channelGeneration(
                      db,
                      orgId,
                      delivery.sourceId,
                      delivery.target
                    )
                  ));
            if (
              delivery.target !== undefined &&
              targetGeneration === undefined
            ) {
              return {
                _tag: "dropped",
                reason: "unchosen",
              } satisfies DoorResult;
            }
            const keyScope = channelKeyScope(
              orgId,
              delivery.sourceId,
              delivery.target,
              targetGeneration
            );
            const payload = yield* sealPayload(
              keyScope,
              orgId,
              deliveryId,
              delivery.payload
            );
            return yield* storeCall(() =>
              db.transaction((tx) =>
                insertDelivery(
                  tx,
                  orgId,
                  { ...delivery, targetGeneration },
                  {
                    deliveryId,
                    keyScope,
                    payload,
                    receivedAt,
                    dedupeSince: ago(receivedAt, limits.dedupeWindow),
                  }
                )
              )
            );
          }).pipe(
            Effect.catchSomeDefect((defect) =>
              defect instanceof KeyDestroyed
                ? Option.some(
                    Effect.succeed({
                      _tag: "dropped",
                      reason: "erased",
                    } satisfies DoorResult)
                  )
                : Option.none()
            ),
            Effect.annotateLogs({ sourceId: delivery.sourceId })
          )
        ),

      claim: (limit) =>
        Effect.gen(function* () {
          const at = yield* now;
          const lease = {
            now: at,
            until: new Date(at.getTime() + Duration.toMillis(limits.lease)),
            token: yield* token,
            maxAttempts: limits.maxAttempts,
          };
          const rows = yield* storeCall(() =>
            claimDeliveries(db, limit, lease)
          );
          return yield* Effect.forEach(rows, (row) =>
            Effect.map(
              row.payload === null
                ? Effect.succeedNone
                : openPayload(row.org_id, row.replay_of ?? row.id, row.payload),
              (payload) => ({ row, payload, token: lease.token })
            )
          );
        }).pipe(Effect.provide(services), Effect.withSpan("IntakeStore.claim")),

      defer: (claimed, wait) =>
        forOrg(
          "defer",
          claimed.row.org_id
        )(
          Effect.flatMap(now, (at) =>
            storeCall(() =>
              deferDelivery(
                db,
                claimed.row,
                claimed.token,
                new Date(at.getTime() + Duration.toMillis(wait))
              )
            )
          ).pipe(Effect.asVoid)
        ),

      finish: (claimed, finished) =>
        forOrg(
          "finish",
          claimed.row.org_id
        )(
          storeCall(() =>
            finishDelivery(db, claimed.row, claimed.token, finished)
          ).pipe(Effect.asVoid)
        ),

      slots: (orgId, deliveryId) =>
        forOrg(
          "slots",
          orgId
        )(storeCall(() => readSlots(db, orgId, deliveryId))),

      remap: (orgId, sourceId, mapping) =>
        forOrg(
          "remap",
          orgId
        )(
          Effect.gen(function* () {
            const at = yield* now;
            const batchId = hashedId(
              "bat",
              orgId,
              sourceId,
              mapping ?? null,
              at.getTime()
            );
            const remapped = yield* storeCall(() =>
              remapSource(db, { at, batchId, mapping, orgId, sourceId })
            );
            return remapped ? Option.some(batchId) : Option.none();
          })
        ),
    });
  })
);
