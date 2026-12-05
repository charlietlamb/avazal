import { Keyring } from "@avazal/crypto/keys/keyring";
import { parseKeyScope } from "@avazal/crypto/scopes/scope";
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
import { hashedId } from "../../store/event-version";
import { storeCall } from "../../store/store-call";
import { makeStoreMethods } from "../../store/store-methods";
import {
  GithubAppActive,
  SourceNotRemovable,
  SourceQuotaReached,
} from "../intake-errors";
import { IntakeLimits } from "../intake-limits";
import { currentEventIds } from "../versions/current-event-ids";
import {
  claimDeliveries,
  deferDelivery,
  finishDelivery,
  readSlots,
  recordOutputs,
} from "./delivery-claims";
import { listDeliveries } from "./delivery-listing";
import { deliveryScope, openPayload, sealPayload } from "./delivery-payload";
import { insertDelivery } from "./delivery-repository";
import { IntakeStore } from "./intake-store";
import { readLastEvents } from "./last-events";
import { remapSource, updateSourceReplaying } from "./remap-repository";
import { rotateStoredSecret } from "./source-admin-repository";
import { deleteSource } from "./source-removal";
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

const githubAppActive = new GithubAppActive({
  hint: "Disconnect the GitHub App before enabling manual GitHub webhooks.",
});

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

      source: (orgId, sourceId, includeInternal) =>
        forOrg(
          "source",
          orgId
        )(readSource(db, orgId, sourceId, includeInternal)),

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
            if (created === "github_app_active") {
              return yield* githubAppActive;
            }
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
            if (updated === "github_app_active") {
              return yield* githubAppActive;
            }
            return updated;
          })
        ),

      removeSource: (orgId, sourceId) =>
        forOrg(
          "removeSource",
          orgId
        )(
          Effect.gen(function* () {
            const removed = yield* storeCall(() =>
              deleteSource(db, orgId, sourceId)
            );
            if (removed === "not_removable") {
              return yield* new SourceNotRemovable({
                hint: "Uninstall the Slack app or disconnect the GitHub App to remove this source.",
              });
            }
            if (removed === "missing") {
              return false;
            }
            const keyring = yield* Keyring;
            yield* Effect.forEach(
              removed,
              (scope) => keyring.destroy(parseKeyScope(scope)),
              { discard: true }
            );
            return true;
          }).pipe(Effect.annotateLogs({ sourceId }))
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
            const keyScope = deliveryScope(
              orgId,
              delivery.sourceId,
              delivery.target
            );
            const payload = yield* sealPayload(
              keyScope,
              orgId,
              deliveryId,
              delivery.payload
            );
            return yield* storeCall(() =>
              db.transaction((tx) =>
                insertDelivery(tx, orgId, delivery, {
                  deliveryId,
                  keyScope,
                  payload,
                  receivedAt,
                  dedupeSince: ago(receivedAt, limits.dedupeWindow),
                })
              )
            );
          }).pipe(Effect.annotateLogs({ sourceId: delivery.sourceId }))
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

      currents: (orgId, logicalIds) =>
        forOrg(
          "currents",
          orgId
        )(storeCall(() => currentEventIds(db, orgId, logicalIds))),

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

      record: (orgId, deliveryId, outputs) =>
        forOrg(
          "record",
          orgId
        )(
          Effect.flatMap(now, (at) =>
            storeCall(() => recordOutputs(db, orgId, deliveryId, outputs, at))
          )
        ),
    });
  })
);
