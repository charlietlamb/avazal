import { sql } from "drizzle-orm";
import { Clock, Effect, Option } from "effect";
import type { LedgerDb } from "../../store/ledger-db";
import { readWatermark } from "../../store/watermark";
import { usesEventMatcher } from "../catalogue";
import { eventArmSequences, eventMatches } from "./event-matcher-candidates";
import {
  commitEventMatches,
  eventTriggerCursor,
  initializeEventTriggerCursor,
} from "./event-trigger-cursor";
import { FIRES_CHANNEL, insertEventFire } from "./fires-repository";
import { enabledTriggers } from "./trigger-repository";

export const matchEvents = (db: LedgerDb, orgId: string) =>
  Effect.gen(function* () {
    const cursor = yield* Effect.flatMap(
      eventTriggerCursor(db, orgId),
      (found) =>
        Option.isSome(found)
          ? Effect.succeed(found)
          : initializeEventTriggerCursor(db, orgId)
    );
    if (Option.isNone(cursor)) {
      return Option.some(0);
    }
    const { seq: after } = cursor.value;
    const upTo = yield* readWatermark(db, orgId);
    if (after >= upTo) {
      return Option.some(0);
    }
    const triggers = (yield* enabledTriggers(db, orgId)).filter(({ draft }) =>
      usesEventMatcher(draft)
    );
    const arms = yield* eventArmSequences(db, orgId);
    const batches = yield* Effect.forEach(triggers, (trigger) => {
      const armSeq = arms.get(trigger.id);
      return armSeq === undefined || armSeq >= upTo
        ? Effect.succeed([])
        : eventMatches(db, orgId, trigger, armSeq, after, upTo);
    });
    const now = new Date(yield* Clock.currentTimeMillis);
    return yield* commitEventMatches(
      db,
      orgId,
      cursor.value,
      upTo,
      async (tx) => {
        let count = 0;
        for (const fire of batches.flat()) {
          count += (await tx.execute(insertEventFire(orgId, fire, now))).rows
            .length;
        }
        if (count > 0) {
          await tx.execute(sql`select pg_notify(${FIRES_CHANNEL}, ${orgId})`);
        }
        return count;
      }
    );
  }).pipe(
    Effect.repeat({ until: Option.isSome }),
    Effect.map(Option.getOrElse(() => 0))
  );
