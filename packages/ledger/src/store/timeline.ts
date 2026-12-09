import { DateTime, Effect, Option, Schema } from "effect";
import type { TimelineGroup, TimelineQuery } from "../schema/timeline-get";
import { WorkItem } from "../schema/work";
import type { Position } from "./cursor";
import { type OpenedEvent, openRows } from "./event-reader";
import type { LedgerDb } from "./ledger-db";
import { type GroupRow, timelineGroups } from "./timeline-repository";
import type { Audience } from "./visible";

const decodeWork = Schema.decodeUnknown(WorkItem);

const workOf = (row: GroupRow) =>
  decodeWork({
    id: row.work_id,
    state: row.work_state,
    anchor: row.work_anchor,
    mergedInto: row.work_merged_into,
    openedAt: row.work_opened_at?.toISOString(),
    lastAt: row.work_last_at?.toISOString(),
  }).pipe(Effect.orDie);

const groupOf = (row: GroupRow, opened: Option.Option<OpenedEvent>) =>
  Option.match(opened, {
    onNone: () => Effect.succeedNone,
    onSome: ({ event }) =>
      row.work_id === undefined
        ? Effect.succeed(
            Option.some<TimelineGroup>({
              _tag: "subject",
              subject: event.subject,
              latest: event,
            })
          )
        : Effect.map(workOf(row), (work) =>
            Option.some<TimelineGroup>({ _tag: "work", work, latest: event })
          ),
  });

const scopeOf = (audience: Audience, asOfSeq: number, q: TimelineQuery) => ({
  ...audience,
  asOfSeq,
  person: "person" in q ? q.person : undefined,
  actor: "actor" in q ? q.actor : undefined,
  from: q.from && DateTime.toDateUtc(q.from),
  to: q.to && DateTime.toDateUtc(q.to),
});

export const makeTimeline =
  (db: LedgerDb) =>
  (
    audience: Audience,
    asOfSeq: number,
    q: TimelineQuery,
    position: Position | undefined
  ) =>
    Effect.gen(function* () {
      const rows = yield* timelineGroups(
        db,
        scopeOf(audience, asOfSeq, q),
        position,
        q.limit + 1
      );
      const page = rows.slice(0, q.limit);
      const opened = yield* openRows(page, "concise");
      const groups = yield* Effect.forEach(page, (row, index) =>
        groupOf(row, opened[index] ?? Option.none())
      );
      const last = page.at(-1);
      return {
        items: groups.flatMap(Option.toArray),
        next:
          rows.length > q.limit && last
            ? { micros: last.occurred_micros, id: last.group_id }
            : undefined,
      };
    });
