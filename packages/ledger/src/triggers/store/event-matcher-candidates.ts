import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import type { LedgerReader } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { select } from "../../store/store-call";
import { typesOfWhen, unsupported } from "../catalogue";
import { firesOf } from "../decide";
import { EVALUATE_DESTINATION } from "../destinations";
import type { NewEventFire } from "./fires-repository";
import { gmailEventMatches } from "./gmail-event-matches";
import { triggerCandidates } from "./trigger-candidates";
import { armedOf, type StoredTrigger } from "./trigger-repository";

export const eventArmSequences = (db: LedgerReader, orgId: string) =>
  select(
    db,
    Schema.Struct({
      id: Schema.String,
      event_armed_seq: Schema.NumberFromString,
    }),
    sql`select id, event_armed_seq from ledger.triggers where org_id = ${orgId} and enabled`
  ).pipe(
    Effect.map(
      (rows) => new Map(rows.map((row) => [row.id, row.event_armed_seq]))
    )
  );

export const eventMatches = (
  db: LedgerReader,
  orgId: string,
  trigger: StoredTrigger,
  armSeq: number,
  after: number,
  upTo: number
) =>
  Effect.gen(function* () {
    const { draft, revision } = trigger;
    if (
      draft.when.sources.some((source) => unsupported(source, true).length > 0)
    ) {
      return [];
    }
    const gmail = draft.when.sources.some(
      ({ _tag }) => _tag === "GmailReceived"
    );
    if (gmail && draft.scope === "organization") {
      return [];
    }
    if (gmail) {
      return yield* gmailEventMatches(db, orgId, trigger, armSeq, after, upTo);
    }
    const armed = armedOf(trigger);
    const found = yield* triggerCandidates(db, orgId, trigger, {
      after: Math.max(after, armSeq),
      upTo,
      since: armed.enabledAt,
      types: typesOfWhen(draft.when),
    });
    if (found.length === 0) {
      return [];
    }
    const visibleAfterArm = new Set(
      (yield* select(
        db,
        Schema.Struct({ id: Schema.String }),
        sql`select id from ledger.events where org_id = ${orgId}
          and seq > ${armSeq} and id = any(${textArray(found.map(({ eventId }) => eventId))})`
      )).map(({ id }) => id)
    );
    const eligible = found.filter(({ eventId }) =>
      visibleAfterArm.has(eventId)
    );
    const groups = Map.groupBy(eligible, ({ eventId }) => eventId);
    const routed =
      draft.condition === undefined
        ? armed
        : { ...armed, destinations: [EVALUATE_DESTINATION] };
    return [...groups.values()].flatMap((contexts) => {
      if (
        draft.condition !== undefined &&
        new Set(contexts.map(({ workId }) => workId)).size > 1
      ) {
        return [];
      }
      const unique = new Map<string, NewEventFire>();
      for (const fire of firesOf(
        [routed],
        contexts.toSorted((left, right) =>
          left.workId < right.workId ? -1 : Number(left.workId > right.workId)
        )
      )) {
        const key = JSON.stringify([fire.destination, fire.cause]);
        if (!unique.has(key)) {
          unique.set(key, {
            ...fire,
            workId: fire.eventId,
            revision,
            armedAt: armed.enabledAt,
            ...(fire.workId === fire.eventId
              ? {}
              : { chainWorkId: fire.workId }),
          });
        }
      }
      return [...unique.values()];
    });
  });
