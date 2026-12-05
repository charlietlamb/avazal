import { DateTime, Effect, Schema } from "effect";
import type { WorkHeadline } from "../schema/work";
import { type WorkListQuery, WorkSummary } from "../schema/work-list";
import type { Position } from "./cursor";
import type { LedgerDb } from "./ledger-db";
import { headlineOf } from "./work-headline";
import { type ListRow, workListRows } from "./work-list-repository";
import { memberSummaries } from "./work-member-summary-repository";
import { itemOf } from "./work-row";

const SCAN_ROWS = 100;
const MAX_SCANS = 5;

const decodeSummary = Schema.decodeUnknown(WorkSummary);

interface Candidate {
  readonly headline: WorkHeadline;
  readonly position: Position;
  readonly row: ListRow;
}

interface Scan {
  readonly done: boolean;
  readonly kept: readonly Candidate[];
  readonly position: Position | undefined;
  readonly scans: number;
}

const candidateOf = (orgId: string, row: ListRow) =>
  Effect.map(
    headlineOf(orgId, row),
    (headline): Candidate => ({
      row,
      headline,
      position: { micros: row.last_micros, id: row.id },
    })
  );

export const makeWorkList =
  (db: LedgerDb) =>
  (
    orgId: string,
    asOfSeq: number,
    q: WorkListQuery,
    start: Position | undefined
  ) =>
    Effect.gen(function* () {
      const scope = {
        orgId,
        asOfSeq,
        person: q.person,
        from: q.from && DateTime.toDateUtc(q.from),
        to: q.to && DateTime.toDateUtc(q.to),
      };
      const size = q.board === undefined ? q.limit + 1 : SCAN_ROWS;
      const step = (scan: Scan) =>
        Effect.gen(function* () {
          const rows = yield* workListRows(db, scope, scan.position, size);
          const built = yield* Effect.forEach(rows, (row) =>
            candidateOf(orgId, row)
          );
          const kept = [
            ...scan.kept,
            ...built.filter(
              ({ headline }) =>
                q.board === undefined || headline.board === q.board
            ),
          ];
          const last = built.at(-1)?.position;
          const scans = scan.scans + 1;
          if (kept.length > q.limit) {
            return {
              kept: kept.slice(0, q.limit),
              position: kept[q.limit - 1]?.position,
              scans,
              done: true,
            };
          }
          if (rows.length < size) {
            return { kept, position: undefined, scans, done: true };
          }
          return { kept, position: last, scans, done: scans >= MAX_SCANS };
        });
      const found = yield* Effect.iterate(
        { kept: [], position: start, scans: 0, done: false } as Scan,
        { while: (scan) => !scan.done, body: step }
      );
      const summaries = new Map(
        (yield* memberSummaries(
          db,
          scope,
          found.kept.map(({ row }) => row.id)
        )).map((summary) => [summary.id, summary])
      );
      const items = yield* Effect.forEach(found.kept, ({ row, headline }) =>
        decodeSummary({
          item: itemOf(row),
          ...headline,
          kinds: summaries.get(row.id)?.kinds ?? [],
          people: summaries.get(row.id)?.people ?? [],
        }).pipe(Effect.orDie)
      );
      return { items, next: found.position };
    });
