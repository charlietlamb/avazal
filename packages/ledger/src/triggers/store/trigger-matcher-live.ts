import { Listener } from "@avazal/db-client/listener";
import { Clock, Effect, Either, Layer } from "effect";
import { LedgerDatabase } from "../../db/ledger-database";
import { OrganizationId } from "../../schema/ids";
import { storeCall } from "../../store/store-call";
import { makeStoreMethods } from "../../store/store-methods";
import { followTail } from "../../store/tail-follower";
import { audienceOf } from "../../store/visible";
import { readWatermark } from "../../store/watermark";
import { typesOfWhen, unsupported, usesEventMatcher } from "../catalogue";
import { firesOf } from "../decide";
import { EventTriggersEnabled } from "../trigger-config";
import { TriggerMatcher } from "../trigger-matcher";
import { candidates } from "./candidates";
import { matchEvents } from "./event-matcher";
import { matchedSeq, saveFires } from "./fires-repository";
import {
  armedOf,
  armedOrgs,
  enabledTriggers,
  type StoredTrigger,
} from "./trigger-repository";

export const TriggerMatcherLive = Layer.effect(
  TriggerMatcher,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const listener = yield* Listener;
    const eventTriggers = yield* EventTriggersEnabled;
    const { forOrg } = yield* makeStoreMethods("TriggerMatcher");

    const ownerFires = (
      orgId: string,
      after: number,
      upTo: number,
      owned: readonly StoredTrigger[]
    ) => {
      const eligible = owned.filter(
        (trigger) =>
          !usesEventMatcher(trigger.draft) &&
          trigger.draft.when.sources.every(
            (source) => unsupported(source).length === 0
          )
      );
      const triggers = eligible.map(armedOf);
      const [first] = eligible;
      if (first === undefined) {
        return Effect.succeed([]);
      }
      return Effect.map(
        candidates(db, audienceOf({ orgId, person: first.ownerId }), {
          after,
          upTo,
          since: new Date(
            Math.min(...triggers.map(({ enabledAt }) => enabledAt.getTime()))
          ),
          types: typesOfWhen({
            sources: eligible.flatMap(({ draft }) => draft.when.sources),
          }),
        }),
        (found) => firesOf(triggers, found)
      );
    };

    const matchLegacy = (orgId: OrganizationId) =>
      forOrg(
        "match",
        orgId
      )(
        Effect.gen(function* () {
          const upTo = yield* readWatermark(db, orgId);
          const after = yield* storeCall(() => matchedSeq(db, orgId));
          if (after >= upTo) {
            return 0;
          }
          const owners = Map.groupBy(
            yield* enabledTriggers(db, orgId),
            ({ ownerId }) => ownerId
          );
          const fires = yield* Effect.forEach(owners.values(), (owned) =>
            ownerFires(orgId, after, upTo, owned)
          );
          const now = new Date(yield* Clock.currentTimeMillis);
          return yield* storeCall(() =>
            saveFires(db, orgId, fires.flat(), upTo, now)
          );
        })
      );

    const match = (orgId: OrganizationId) =>
      eventTriggers
        ? Effect.zipWith(
            Effect.either(matchLegacy(orgId)),
            Effect.either(forOrg("matchEvents", orgId)(matchEvents(db, orgId))),
            (legacy, events) => Either.zipWith(legacy, events, (a, b) => a + b),
            { concurrent: true }
          ).pipe(Effect.flatten)
        : matchLegacy(orgId);

    const catchUp = Effect.flatMap(armedOrgs(db), (rows) =>
      Effect.forEach(
        rows,
        ({ org_id: orgId }) =>
          match(OrganizationId.make(orgId)).pipe(
            Effect.catchAll((error) =>
              Effect.logWarning("trigger matching failed", error)
            ),
            Effect.annotateLogs({ orgId })
          ),
        { discard: true }
      )
    ).pipe(Effect.withSpan("TriggerMatcher.catchUp"));

    const run = followTail(listener, catchUp, "trigger catch-up failed").pipe(
      Effect.withSpan("TriggerMatcher.run")
    );

    return TriggerMatcher.of({ match, catchUp, run });
  })
);
