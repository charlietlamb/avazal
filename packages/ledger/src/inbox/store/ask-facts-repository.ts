import { sql } from "drizzle-orm";
import { Array as Arr, Effect, Schema } from "effect";
import { WorkId } from "../../schema/ids";
import { Nullable } from "../../store/event-columns";
import type { LedgerReader } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { select } from "../../store/store-call";
import { probe, visible } from "../../store/visible";
import { headlinesOf } from "../../store/work-headline";
import {
  headlineColumns,
  headlineJoin,
} from "../../store/work-headline-repository";
import { pinnedItems } from "../../store/work-pinned";
import type { WorkScope } from "../../store/work-repository";
import { WorkRow } from "../../store/work-row";
import { factsOf, type Membership, type Thread } from "../facts-of";
import { askLabels } from "./ask-labels-repository";
import { chainMoves } from "./finish-repository";
import { actorsOfPeople } from "./person-actors-repository";
import {
  chainSubject,
  REOPENED,
  threadEvents,
  wholeThread,
} from "./thread-events-repository";
import type { Drafted, ViewerAsk } from "./viewer-asks-repository";
import { workLifecycle } from "./work-request-lifecycle";
import { workRequests } from "./work-requests-repository";

const RangeRow = Schema.Struct({
  root: Schema.String,
  member_seq: Schema.NumberFromString,
  member_until: Nullable(Schema.NumberFromString),
  ...WorkRow.fields,
});
type RangeRow = typeof RangeRow.Type;

type Chained = Pick<Thread, "chain" | "memberships">;

const rangeRows = (db: LedgerReader, scope: WorkScope, roots: string[]) =>
  select(
    db,
    RangeRow,
    sql`select m.subject as root, m.seq::text as member_seq, m.until_seq::text as member_until,
        w.id, w.state, ${probe.visibleAnchor(scope, scope.asOfSeq, sql`w.anchor`)} as anchor,
        w.merged_into, w.opened_at, w.last_at, ${headlineColumns}
      from ledger.work_members m
      join ${pinnedItems(scope)} w on w.org_id = m.org_id and w.id = m.work_id
      ${headlineJoin(scope, scope.asOfSeq, visible)}
      where m.org_id = ${scope.orgId} and m.subject = any(${textArray(roots)})
        and m.kind = 'part_of' and m.seq <= ${scope.asOfSeq}
        and ${probe.visibleSubject(scope, scope.asOfSeq, sql`m.subject`)}`
  );

const isLive = (scope: WorkScope, row: RangeRow) =>
  row.member_until === undefined || row.member_until > scope.asOfSeq;

const chainsOf = (db: LedgerReader, scope: WorkScope, roots: string[]) =>
  Effect.gen(function* () {
    const rows = yield* rangeRows(db, scope, roots);
    const headlines = yield* headlinesOf(scope.orgId, rows);
    const chained = new Map<string, Chained>();
    for (const [row, headline] of Arr.zip(rows, headlines)) {
      const chain = {
        id: WorkId.make(row.id),
        key: headline.key,
        title: headline.title,
      };
      const live = isLive(scope, row);
      const now = chained.get(row.root) ?? { memberships: [] };
      const membership: Membership = {
        chain,
        seq: row.member_seq,
        ...(live ? {} : { untilSeq: row.member_until }),
      };
      chained.set(row.root, {
        ...now,
        ...(live ? { chain } : {}),
        memberships: [...now.memberships, membership],
      });
    }
    return chained;
  });

export const askFacts = (
  db: LedgerReader,
  scope: WorkScope,
  { asks, named }: Drafted
) =>
  Effect.map(
    Effect.all([unnamedFacts(db, scope, asks), named], {
      concurrency: "unbounded",
    }),
    ([facts, names]) =>
      facts.map((fact) => ({
        ...fact,
        ask: names.get(fact.ask.id) ?? fact.ask,
      }))
  );

const workRequestKey = (id: string) => `request:${id}`;

const unnamedFacts = (
  db: LedgerReader,
  scope: WorkScope,
  asks: readonly ViewerAsk[]
) =>
  Effect.gen(function* () {
    const requests = yield* workRequests(db, scope, asks);
    const roots = [
      ...new Set([
        ...asks.map(({ root }) => root),
        ...[...requests.values()].map(({ subject }) => subject),
      ]),
    ];
    const people = asks.flatMap(({ ask }) => ask.addressee.person ?? []);
    const [chains, labels, actorsOf] = yield* Effect.all(
      [
        chainsOf(db, scope, roots),
        askLabels(
          db,
          scope,
          asks.map(({ ask }) => ask.id),
          asks.map(({ ask }) => ask.event.id)
        ),
        actorsOfPeople(db, scope, [...new Set(people)]),
      ],
      { concurrency: "unbounded" }
    );
    const chainIds = [...chains.values()].flatMap(({ chain }) =>
      chain ? [chain.id] : []
    );
    const [events, moves] = yield* Effect.all(
      [
        threadEvents(db, scope, [
          ...asks.map(({ ask, root, firstEventId }) => ({
            key: ask.id,
            root,
            afterEvent: ask.event.id,
            ...(labels.hasPromise(ask.id) ? { firstEvent: firstEventId } : {}),
            withdrawals: labels.withdrawals(ask.id),
          })),
          ...asks.flatMap(({ ask }) => {
            const target = requests.get(ask.event.id);
            return target === undefined
              ? []
              : [
                  {
                    key: workRequestKey(ask.id),
                    root: target.subject,
                    afterEvent: ask.event.id,
                  },
                ];
          }),
          ...chainIds.map((id) => wholeThread(chainSubject(id))),
        ]),
        chainMoves(db, scope, chainIds),
      ],
      { concurrency: "unbounded" }
    );
    return asks.map(({ ask, root }) => {
      const target = requests.get(ask.event.id);
      const chained = chains.get(target?.subject ?? root) ?? {
        memberships: [],
      };
      const chainMovesById = ask.reason === "issue" ? moves.native : moves.all;
      const moved = (chained.chain && chainMovesById.get(chained.chain.id)) ?? {
        finishes: [],
        reopens: [],
      };
      const lifecycle =
        ask.reason !== "issue" && chained.chain
          ? (events.get(chainSubject(chained.chain.id)) ?? []).flatMap(
              ({ event }) => (event.type === REOPENED ? [event] : [])
            )
          : [];
      const facts = factsOf(ask, {
        ...chained,
        addressee: actorsOf(ask.addressee.person),
        finishes: moved.finishes,
        reopens: [...moved.reopens, ...lifecycle],
        nativeLifecycle: workLifecycle(
          target,
          events.get(workRequestKey(ask.id)) ?? []
        ),
        events: events.get(ask.id) ?? [],
        judged: labels.judged(ask.id),
        ...(labels.request(ask.event.id) === undefined
          ? {}
          : { request: labels.request(ask.event.id) }),
      });
      return { ...facts, rating: labels.rating(ask.event.id) };
    });
  });
