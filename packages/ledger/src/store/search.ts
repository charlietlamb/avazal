import { isBlankQuery, matchesQuery } from "@avazal/search/search/query";
import { normalise } from "@avazal/search/search/text";
import { Effect, Option } from "effect";
import type { Position, Resume } from "./cursor";
import type { EventRow } from "./event-columns";
import { openEvents } from "./event-reader";
import type { LedgerDb } from "./ledger-db";
import { take } from "./page-take";
import {
  exactTail,
  HEAD_ROWS,
  hasOlder,
  headScan,
  type Scope,
} from "./search-repository";

const FIRST_WINDOW_DAYS = 30;
const MAX_WINDOW_DAYS = 3650;
const DAY_MICROS = 86_400_000_000;

export interface Found {
  readonly items: ReturnType<typeof take>["items"];
  readonly next: Resume | undefined;
  readonly truncated: boolean;
}

const recheck = (rows: readonly EventRow[], scope: Scope) =>
  Effect.map(openEvents(rows, scope.query.format), (opened) =>
    isBlankQuery(scope.terms)
      ? opened
      : opened.filter(({ body }) =>
          matchesQuery(
            [body.title, body.text ?? ""].flatMap(normalise),
            scope.terms
          )
        )
  );

const takeChecked = (rows: readonly EventRow[], scope: Scope, need: number) =>
  Effect.map(recheck(rows, scope), (accepted) => take(rows, accepted, need));

export const makeSearch = (db: LedgerDb, boxMs: number) => {
  const found = (
    asOfSeq: number,
    items: Found["items"],
    position: Position | undefined,
    extra: { windowDays?: number; truncated?: boolean } = {}
  ): Found => ({
    items,
    next: position && { asOfSeq, position, windowDays: extra.windowDays },
    truncated: extra.truncated ?? false,
  });

  const scanFrom = (scope: Scope, from: Position | undefined) =>
    Effect.gen(function* () {
      const { limit } = scope.query;
      const head = yield* headScan(db, scope, from, limit + 1);
      const taken = yield* takeChecked(head.rows, scope, limit);
      const position =
        taken.next ?? (head.scanned < HEAD_ROWS ? undefined : head.boundary);
      return { head, taken, position };
    });

  const browse = (scope: Scope, from: Position | undefined) =>
    Effect.gen(function* () {
      const { limit } = scope.query;
      const rows = yield* exactTail(
        db,
        scope,
        from,
        undefined,
        limit + 1,
        boxMs
      );
      if (Option.isNone(rows)) {
        return yield* scanned(scope, from);
      }
      const taken = yield* takeChecked(rows.value, scope, limit);
      return found(scope.asOfSeq, taken.items, taken.next);
    });

  const scanned = (scope: Scope, from: Position | undefined) =>
    Effect.gen(function* () {
      const { limit } = scope.query;
      const { head, taken, position } = yield* scanFrom(scope, from);
      const need = limit - taken.items.length;
      if (taken.next !== undefined || position === undefined || need === 0) {
        return found(scope.asOfSeq, taken.items, position);
      }
      const boundary = head.boundary ?? position;
      const rows = yield* exactTail(
        db,
        scope,
        boundary,
        undefined,
        need + 1,
        boxMs
      );
      if (Option.isNone(rows)) {
        return found(scope.asOfSeq, taken.items, boundary, {
          windowDays: FIRST_WINDOW_DAYS,
          truncated: true,
        });
      }
      const tail = yield* takeChecked(rows.value, scope, need);
      return found(scope.asOfSeq, [...taken.items, ...tail.items], tail.next);
    });

  const older = (scope: Scope, from: Position, windowDays: number) =>
    Effect.gen(function* () {
      const since = from.micros - windowDays * DAY_MICROS;
      const rows = yield* exactTail(
        db,
        scope,
        from,
        since,
        scope.query.limit + 1,
        boxMs
      );
      if (Option.isNone(rows) && windowDays > 1) {
        return found(scope.asOfSeq, [], from, {
          windowDays: Math.floor(windowDays / 2),
          truncated: true,
        });
      }
      if (Option.isNone(rows)) {
        const { taken, position } = yield* scanFrom(scope, from);
        return found(scope.asOfSeq, taken.items, position, {
          windowDays: 1,
          truncated: true,
        });
      }
      const taken = yield* takeChecked(rows.value, scope, scope.query.limit);
      if (taken.next !== undefined) {
        return found(scope.asOfSeq, taken.items, taken.next, { windowDays });
      }
      const more = yield* hasOlder(db, scope, since);
      return found(
        scope.asOfSeq,
        taken.items,
        more ? { micros: since, id: "" } : undefined,
        { windowDays: Math.min(windowDays * 2, MAX_WINDOW_DAYS) }
      );
    });

  const fresh = (scope: Scope, from: Position | undefined) =>
    isBlankQuery(scope.terms) ? browse(scope, from) : scanned(scope, from);

  return (scope: Scope, resume: Resume) =>
    resume.windowDays !== undefined && resume.position !== undefined
      ? older(scope, resume.position, resume.windowDays)
      : fresh(scope, resume.position);
};
