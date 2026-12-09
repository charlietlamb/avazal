import { Array as Arr, DateTime, Effect, Schema } from "effect";
import type { WorkHeadline } from "../schema/work";
import {
  type WorkListQuery,
  type WorkStatus,
  WorkSummary,
} from "../schema/work-list";
import type { Position } from "./cursor";
import type { LedgerDb } from "./ledger-db";
import type { Audience } from "./visible";
import { headlinesOf } from "./work-headline";
import { type ListRow, workListRows } from "./work-list-repository";
import { memberSummaries } from "./work-member-summary-repository";
import { itemOf } from "./work-row";
import { statusOf } from "./work-status";

const SCAN_ROWS = 100;
const MAX_SCANS = 5;

const matcher = (q: WorkListQuery) => {
  const needle = q.q?.trim().toLowerCase();
  return {
    filtered: q.board !== undefined || Boolean(needle),
    keep: ({ key, title, board }: WorkHeadline) =>
      (q.board === undefined || board === q.board) &&
      (!needle || `${key} ${title}`.toLowerCase().includes(needle)),
  };
};

const decodeSummary = Schema.decodeUnknown(WorkSummary);

interface Candidate {
  readonly headline: WorkHeadline;
  readonly position: Position;
  readonly row: ListRow;
  readonly status: WorkStatus["Encoded"] | undefined;
}

interface Scan {
  readonly done: boolean;
  readonly kept: readonly Candidate[];
  readonly position: Position | undefined;
  readonly scans: number;
}

const candidateOf = (orgId: string, row: ListRow, headline: WorkHeadline) =>
  Effect.map(
    statusOf(orgId, row),
    (status): Candidate => ({
      row,
      headline,
      status,
      position: { micros: row.last_micros, id: row.id },
    })
  );

export const makeWorkList =
  (db: LedgerDb) =>
  (
    audience: Audience,
    asOfSeq: number,
    q: WorkListQuery,
    start: Position | undefined
  ) =>
    Effect.gen(function* () {
      const scope = {
        ...audience,
        asOfSeq,
        person: q.person,
        from: q.from && DateTime.toDateUtc(q.from),
        to: q.to && DateTime.toDateUtc(q.to),
      };
      const { filtered, keep } = matcher(q);
      const size = filtered ? SCAN_ROWS : q.limit + 1;
      const step = (scan: Scan) =>
        Effect.gen(function* () {
          const rows = yield* workListRows(db, scope, scan.position, size);
          const headlines = yield* headlinesOf(audience.orgId, rows, {
            db,
            scope,
          });
          const built = yield* Effect.forEach(
            Arr.zip(rows, headlines),
            ([row, headline]) => candidateOf(audience.orgId, row, headline)
          );
          const kept = [
            ...scan.kept,
            ...built.filter(({ headline }) => keep(headline)),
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
      const items = yield* Effect.forEach(
        found.kept,
        ({ row, headline, status }) =>
          decodeSummary({
            item: itemOf(row),
            ...headline,
            ...(status === undefined ? {} : { status }),
            kinds: summaries.get(row.id)?.kinds ?? [],
            people: summaries.get(row.id)?.people ?? [],
          }).pipe(Effect.orDie)
      );
      return { items, next: found.position };
    });
