import { sql } from "drizzle-orm";
import { Array as Arr, Effect } from "effect";
import type { WorkId } from "../../schema/ids";
import type { LedgerEvent } from "../../schema/ledger-event";
import type { BoardState } from "../../schema/work";
import type { LedgerReader } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { select } from "../../store/store-call";
import { liveAt, probe } from "../../store/visible";
import { headlinesOf } from "../../store/work-headline";
import { DEPLOYED } from "../../store/work-headline-repository";
import { pinnedItems } from "../../store/work-pinned";
import type { WorkScope } from "../../store/work-repository";
import { WorkRow } from "../../store/work-row";
import { STATED_TYPE_PREFIX, typedLifecycle } from "../../work/lifecycle-state";
import { type Finish, finishOf, isReopen } from "../finish";
import { eventsById } from "./events-by-id";
import { shippedCommit, shippedPulls } from "./shipped-pulls-repository";

const candidateRows = (
  db: LedgerReader,
  scope: WorkScope,
  chains: readonly WorkId[]
) =>
  select(
    db,
    WorkRow,
    sql`select w.id, w.state, w.anchor, w.merged_into, w.opened_at, w.last_at,
        c.head_id, c.head_type, c.head_body, c.deploy_id, c.deploy_type, false as open_change
      from ${pinnedItems(scope)} w
      join lateral (
        select e.id as head_id, e.type as head_type, e.body as head_body,
          null::text as deploy_id, null::text as deploy_type, e.seq
        from ledger.events e
        where e.subject = w.anchor and ${probe.visible(scope, scope.asOfSeq)}
          and (e.type = any(${textArray(typedLifecycle)}) or starts_with(e.type, ${STATED_TYPE_PREFIX}))
        union all
        select null, null, null, e.id, e.type, e.seq
        from ledger.work_members m
        join ledger.events e on e.org_id = m.org_id and e.subject = m.subject
        where m.org_id = w.org_id and m.work_id = w.id and m.kind in ('part_of', 'touches')
          and ${liveAt("m", scope.asOfSeq)} and e.type = any(${textArray(DEPLOYED)})
          and ${probe.visible(scope, scope.asOfSeq)}
      ) c on true
      where w.id = any(${textArray(chains)})
      order by c.seq`
  );

interface ChainMoves {
  readonly finishes: Finish[];
  readonly reopens: LedgerEvent[];
}

export const chainMoves = (
  db: LedgerReader,
  scope: WorkScope,
  chains: readonly WorkId[]
) =>
  Effect.gen(function* () {
    const rows = yield* candidateRows(db, scope, chains);
    const events = yield* eventsById(
      db,
      scope,
      rows.flatMap((row) => row.deploy_id ?? row.head_id ?? [])
    );
    const moves = new Map<string, ChainMoves>();
    const boards = new Map<string, BoardState>();
    const headlines = yield* headlinesOf(scope.orgId, rows);
    for (const [row, headline] of Arr.zip(rows, headlines)) {
      const event = events.get(row.deploy_id ?? row.head_id ?? "");
      const { board } = headline;
      const deployed = row.deploy_id !== undefined;
      const before = boards.get(row.id);
      if (!deployed) {
        boards.set(row.id, board);
      }
      const chain = moves.get(row.id) ?? { finishes: [], reopens: [] };
      moves.set(row.id, chain);
      const finish =
        event &&
        finishOf(
          board,
          event,
          row.deploy_type !== undefined && DEPLOYED.includes(row.deploy_type)
        );
      if (finish && (deployed || before !== board)) {
        chain.finishes.push(finish);
      }
      if (event && !deployed && isReopen(before, board)) {
        chain.reopens.push(event);
      }
    }
    const finishes = [...moves.values()].flatMap((chain) => chain.finishes);
    const pulls = yield* shippedPulls(
      db,
      scope,
      finishes.flatMap(({ event }) => shippedCommit(event) ?? [])
    );
    const withPull = (finish: Finish): Finish => {
      const pr = pulls.get(shippedCommit(finish.event) ?? "");
      return pr === undefined ? finish : { ...finish, pr };
    };
    return new Map(
      [...moves].map(([id, chain]) => [
        id,
        { ...chain, finishes: chain.finishes.map(withPull) },
      ])
    );
  });
