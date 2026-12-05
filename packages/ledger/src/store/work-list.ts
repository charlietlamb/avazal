import { DateTime, Effect, Schema } from "effect";
import type { StoreUnavailable } from "../schema/errors";
import type { WorkListQuery } from "../schema/work-list";
import { WorkSummary } from "../schema/work-list";
import type { Position } from "./cursor";
import type { LedgerDb } from "./ledger-db";
import { headlineOf } from "./work-headline";
import { type ListRow, workListRows } from "./work-list-repository";
import { itemOf } from "./work-row";

const SCAN_ROWS = 100;
const MAX_SCANS = 5;

type Needs = Effect.Effect.Context<ReturnType<typeof headlineOf>>;

const decodeSummary = Schema.decodeUnknown(WorkSummary);

const summaryOf = (orgId: string, row: ListRow) =>
  Effect.gen(function* () {
    const headline = yield* headlineOf(orgId, row);
    const summary = yield* decodeSummary({
      item: itemOf(row),
      ...headline,
      kinds: row.kinds,
      people: row.people,
    }).pipe(Effect.orDie);
    return { summary, position: { micros: row.last_micros, id: row.id } };
  });

interface Found {
  readonly items: readonly WorkSummary[];
  readonly next: Position | undefined;
}

export const makeWorkList =
  (db: LedgerDb) =>
  (
    orgId: string,
    asOfSeq: number,
    q: WorkListQuery,
    start: Position | undefined
  ) => {
    const scope = {
      orgId,
      asOfSeq,
      person: q.person,
      from: q.from && DateTime.toDateUtc(q.from),
      to: q.to && DateTime.toDateUtc(q.to),
    };
    const size = q.board === undefined ? q.limit + 1 : SCAN_ROWS;
    const scan = (
      position: Position | undefined,
      kept: readonly { summary: WorkSummary; position: Position }[],
      scans: number
    ): Effect.Effect<Found, StoreUnavailable, Needs> =>
      Effect.gen(function* () {
        const rows = yield* workListRows(db, scope, position, size);
        const built = yield* Effect.forEach(rows, (row) =>
          summaryOf(orgId, row)
        );
        const all = [
          ...kept,
          ...built.filter(
            ({ summary }) => q.board === undefined || summary.board === q.board
          ),
        ];
        const last = built.at(-1);
        if (all.length > q.limit) {
          return {
            items: all.slice(0, q.limit).map(({ summary }) => summary),
            next: all[q.limit - 1]?.position,
          };
        }
        if (last === undefined || rows.length < size || scans >= MAX_SCANS) {
          return {
            items: all.map(({ summary }) => summary),
            next: rows.length < size ? undefined : last?.position,
          };
        }
        return yield* scan(last.position, all, scans + 1);
      });
    return scan(start, [], 1);
  };
