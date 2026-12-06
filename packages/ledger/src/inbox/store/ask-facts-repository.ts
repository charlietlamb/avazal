import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { WorkId } from "../../schema/ids";
import { Nullable } from "../../store/event-columns";
import type { LedgerReader } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { select } from "../../store/store-call";
import { visibleAnchor, visibleSubject } from "../../store/visible";
import { headlineOf } from "../../store/work-headline";
import {
  DEPLOYED,
  headlineColumns,
  headlineJoin,
} from "../../store/work-headline-repository";
import { pinnedItems } from "../../store/work-pinned";
import type { WorkScope } from "../../store/work-repository";
import { WorkRow } from "../../store/work-row";
import { factsOf, type Membership, type Thread } from "../facts-of";
import { finishOf } from "../finish";
import { askLabels } from "./ask-labels-repository";
import { eventsById } from "./events-by-id";
import {
  chainSubject,
  REOPENED,
  threadEvents,
} from "./thread-events-repository";
import type { ViewerAsk } from "./viewer-asks-repository";

const RangeRow = Schema.Struct({
  root: Schema.String,
  member_seq: Schema.NumberFromString,
  member_until: Nullable(Schema.NumberFromString),
  ...WorkRow.fields,
});
type RangeRow = typeof RangeRow.Type;

type Chained = Pick<Thread, "chain" | "finish" | "memberships">;

const rangeRows = (db: LedgerReader, scope: WorkScope, roots: string[]) =>
  select(
    db,
    RangeRow,
    sql`select m.subject as root, m.seq::text as member_seq, m.until_seq::text as member_until,
        w.id, w.state, ${visibleAnchor(scope.orgId, scope.asOfSeq, sql`w.anchor`)} as anchor,
        w.merged_into, w.opened_at, w.last_at, ${headlineColumns}
      from ledger.work_members m
      join ${pinnedItems(scope)} w on w.org_id = m.org_id and w.id = m.work_id
      ${headlineJoin(scope.orgId, scope.asOfSeq)}
      where m.org_id = ${scope.orgId} and m.subject = any(${textArray(roots)})
        and m.kind = 'part_of' and m.seq <= ${scope.asOfSeq}
        and ${visibleSubject(scope.orgId, scope.asOfSeq, sql`m.subject`)}`
  );

const isLive = (scope: WorkScope, row: RangeRow) =>
  row.member_until === undefined || row.member_until > scope.asOfSeq;

const chainsOf = (db: LedgerReader, scope: WorkScope, roots: string[]) =>
  Effect.gen(function* () {
    const rows = yield* rangeRows(db, scope, roots);
    const ranges = yield* Effect.forEach(rows, (row) =>
      Effect.map(headlineOf(scope.orgId, row), (headline) => ({
        row,
        headline,
        chain: {
          id: WorkId.make(row.id),
          key: headline.key,
          title: headline.title,
        },
      }))
    );
    const live = ranges.filter(({ row }) => isLive(scope, row));
    const finishedBy = (row: RangeRow) =>
      row.deploy_type === DEPLOYED ? row.deploy_id : row.head_id;
    const events = yield* eventsById(
      db,
      scope,
      live.flatMap(({ row }) => finishedBy(row) ?? [])
    );
    const chained = new Map<string, Chained>();
    for (const { row, chain } of ranges) {
      const now = chained.get(row.root) ?? { memberships: [] };
      const membership: Membership = {
        chain,
        seq: row.member_seq,
        ...(isLive(scope, row) ? {} : { untilSeq: row.member_until }),
      };
      chained.set(row.root, {
        ...now,
        memberships: [...now.memberships, membership],
      });
    }
    for (const { row, chain, headline } of live) {
      const by = finishedBy(row);
      const event = by === undefined ? undefined : events.get(by);
      const finish =
        event && finishOf(headline.board, event, row.deploy_type === DEPLOYED);
      const now = chained.get(row.root) ?? { memberships: [] };
      chained.set(row.root, { ...now, chain, ...(finish ? { finish } : {}) });
    }
    return chained;
  });

export const askFacts = (
  db: LedgerReader,
  scope: WorkScope,
  asks: readonly ViewerAsk[]
) =>
  Effect.gen(function* () {
    const roots = [...new Set(asks.map(({ root }) => root))];
    const [chains, labels] = yield* Effect.all(
      [
        chainsOf(db, scope, roots),
        askLabels(
          db,
          scope.orgId,
          asks.map(({ ask }) => ask.id),
          asks.map(({ ask }) => ask.event.id)
        ),
      ],
      { concurrency: "unbounded" }
    );
    const chainIds = [...chains.values()].flatMap(({ chain }) =>
      chain ? [chain.id] : []
    );
    const events = yield* threadEvents(db, scope, [
      ...asks.map(({ ask, root }) => ({ root, after: ask.event.seq })),
      ...chainIds.map((id) => ({ root: chainSubject(id), after: 0 })),
    ]);
    return asks.map(({ ask, root }) => {
      const chained = chains.get(root) ?? { memberships: [] };
      return factsOf(ask, {
        ...chained,
        events: (events.get(root) ?? []).filter(
          ({ event }) => event.seq > ask.event.seq
        ),
        reopens: chained.chain
          ? (events.get(chainSubject(chained.chain.id)) ?? []).flatMap(
              ({ event }) => (event.type === REOPENED ? [event] : [])
            )
          : [],
        judged: labels.judged(ask.id),
        ...(labels.request(ask.event.id) === undefined
          ? {}
          : { request: labels.request(ask.event.id) }),
      });
    });
  });
