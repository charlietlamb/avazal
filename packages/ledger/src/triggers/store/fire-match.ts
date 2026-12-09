import { Effect, Option } from "effect";
import type { LedgerDb } from "../../store/ledger-db";
import { readWatermark } from "../../store/watermark";
import { decide } from "../decide";
import type { ClaimedFire } from "./fires-repository";
import { triggerCandidates } from "./trigger-candidates";
import { armedOf, type StoredTrigger } from "./trigger-repository";

const EPOCH = new Date(0);

export const fireMatch = (
  db: LedgerDb,
  fire: ClaimedFire,
  trigger: StoredTrigger
) =>
  Effect.gen(function* () {
    const { orgId, seq, type } = fire;
    if (seq === undefined || type === undefined) {
      return;
    }
    const found = yield* triggerCandidates(db, orgId, trigger, {
      after: seq - 1,
      upTo: yield* readWatermark(db, orgId),
      since: EPOCH,
      types: [type],
      eventId: fire.eventId,
    });
    if (
      fire.perEvent &&
      trigger.draft.condition !== undefined &&
      new Set(found.map(({ workId }) => workId)).size > 1
    ) {
      return;
    }
    const armed = armedOf(trigger);
    for (const { workId, facts } of found) {
      if (workId !== (fire.chainWorkId ?? fire.workId)) {
        continue;
      }
      for (const source of armed.sources) {
        const decision = decide({ enabledAt: armed.enabledAt, source }, facts);
        if (Option.isSome(decision) && decision.value.cause === fire.cause) {
          return { workId, facts, tickets: decision.value.tickets };
        }
      }
    }
    return;
  });
