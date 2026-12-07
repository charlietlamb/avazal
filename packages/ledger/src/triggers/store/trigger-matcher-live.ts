import { Listener } from "@avazal/db-client/listener";
import { Clock, Effect, Layer } from "effect";
import { LedgerDatabase } from "../../db/ledger-database";
import { OrganizationId } from "../../schema/ids";
import { storeCall } from "../../store/store-call";
import { makeStoreMethods } from "../../store/store-methods";
import { followTail } from "../../store/tail-follower";
import { audienceOf } from "../../store/visible";
import { readWatermark } from "../../store/watermark";
import { typesOfWhen } from "../catalogue";
import { type ArmedTrigger, firesOf } from "../decide";
import { TriggerConfig } from "../trigger-config";
import { TriggerMatcher } from "../trigger-matcher";
import { candidates } from "./candidates";
import { matchedSeq, saveFires } from "./fires-repository";
import {
  armedOrgs,
  enabledTriggers,
  type StoredTrigger,
} from "./trigger-repository";

const armed = (trigger: StoredTrigger): ArmedTrigger => ({
  id: trigger.id,
  enabledAt: trigger.enabledAt ?? trigger.createdAt,
  sources: trigger.draft.when.sources,
});

export const TriggerMatcherLive = Layer.effect(
  TriggerMatcher,
  Effect.gen(function* () {
    const db = yield* LedgerDatabase;
    const listener = yield* Listener;
    const { forOrg } = yield* makeStoreMethods("TriggerMatcher");

    const ownerFires = (
      orgId: string,
      after: number,
      upTo: number,
      owned: readonly StoredTrigger[]
    ) => {
      const triggers = owned.map(armed);
      const [first] = owned;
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
            sources: owned.flatMap(({ draft }) => draft.when.sources),
          }),
        }),
        (found) => firesOf(triggers, found)
      );
    };

    const match = (orgId: OrganizationId) =>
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

export const TriggerMatcherWorkersLive = Layer.scopedDiscard(
  Effect.gen(function* () {
    const { enabled } = yield* TriggerConfig;
    if (enabled) {
      yield* Effect.forkScoped((yield* TriggerMatcher).run);
    }
  })
);
