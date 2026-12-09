import { sql } from "drizzle-orm";
import { Array as Arr, Effect, Schema } from "effect";
import type { WorkId } from "../../schema/ids";
import type { LedgerEvent } from "../../schema/ledger-event";
import type { BoardState } from "../../schema/work";
import { GITHUB_APP_KIND, LINEAR_APP_KIND } from "../../sources/source-kind";
import type { LedgerReader } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { select } from "../../store/store-call";
import { effectiveEdge, liveAt, probe } from "../../store/visible";
import { headlinesOf } from "../../store/work-headline";
import { DEPLOYED } from "../../store/work-headline-repository";
import { pinnedItems } from "../../store/work-pinned";
import type { WorkScope } from "../../store/work-repository";
import { WorkRow } from "../../store/work-row";
import { STATED_TYPE_PREFIX, typedLifecycle } from "../../work/lifecycle-state";
import { type Finish, finishOf, isReopen } from "../finish";
import { eventsById } from "./events-by-id";
import { shippedCommit, shippedPulls } from "./shipped-pulls-repository";

const CandidateRow = Schema.Struct({
  ...WorkRow.fields,
  confirmed_production: Schema.Boolean,
  native_lifecycle: Schema.Boolean,
});

const candidateRows = (
  db: LedgerReader,
  scope: WorkScope,
  chains: readonly WorkId[]
) =>
  select(
    db,
    CandidateRow,
    sql`select w.id, w.state, w.anchor, w.merged_into, w.opened_at, w.last_at,
        c.head_id, c.head_type, c.head_body, c.deploy_id, c.deploy_type, c.confirmed_production, c.native_lifecycle, false as open_change
      from ${pinnedItems(scope)} w
      join lateral (
        select e.id as head_id, e.type as head_type, e.body as head_body,
          null::text as deploy_id, null::text as deploy_type, false as confirmed_production,
          coalesce(case when starts_with(e.type, ${STATED_TYPE_PREFIX}) then s.kind = ${LINEAR_APP_KIND}
            else s.kind in ('github', ${GITHUB_APP_KIND}) end, false) as native_lifecycle, e.seq
        from ledger.events e
        left join ledger.sources s on s.org_id = e.org_id and s.id = e.source_id
        where e.subject = w.anchor and ${probe.visible(scope, scope.asOfSeq)}
          and (e.type = any(${textArray(typedLifecycle)}) or starts_with(e.type, ${STATED_TYPE_PREFIX}))
        union all
        select null, null, null, e.id, e.type,
          case when e.type = 'github.deployment.success' and s.kind in ('github', ${GITHUB_APP_KIND}) then exists (
            select 1 from ledger.edges ship
            join ledger.edges change on change.org_id = ship.org_id and change.from_ref = ship.to_ref
            join ledger.work_members pull on pull.org_id = change.org_id
              and pull.work_id = w.id and pull.subject = change.to_ref
            where ship.org_id = e.org_id and ship.from_ref = e.id
              and ship.rel = 'ships' and ship.tier = 'verified'
              and ${liveAt("ship", scope.asOfSeq)} and ${effectiveEdge("ship", scope.asOfSeq)}
              and change.rel = 'child_of' and change.tier = 'verified'
              and ${liveAt("change", scope.asOfSeq)} and ${effectiveEdge("change", scope.asOfSeq)}
              and pull.kind = 'part_of' and ${liveAt("pull", scope.asOfSeq)}
              and ${probe.visibleSubject(scope, scope.asOfSeq, sql`pull.subject`)}
          ) else false end, false, e.seq
        from ledger.work_members m
        join ledger.events e on e.org_id = m.org_id and e.subject = m.subject
        join ledger.sources s on s.org_id = e.org_id and s.id = e.source_id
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

const withProductionEvidence = (
  finish: Finish,
  confirmedProduction: boolean
): Finish =>
  confirmedProduction ? { ...finish, confirmedProduction } : finish;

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
    const headlines = yield* headlinesOf(scope.orgId, rows);
    const entries = Arr.zip(rows, headlines);
    const collect = (candidates: typeof entries) => {
      const boards = new Map<string, BoardState>();
      const moves = new Map<string, ChainMoves>();
      for (const [row, { board }] of candidates) {
        const event = events.get(row.deploy_id ?? row.head_id ?? "");
        const deployed = row.deploy_id !== undefined;
        const before = boards.get(row.id);
        if (!deployed) {
          boards.set(row.id, board);
        }
        const chain = moves.get(row.id) ?? { finishes: [], reopens: [] };
        moves.set(row.id, chain);
        const finish =
          (deployed || before !== board) &&
          event &&
          finishOf(board, event, deployed);
        if (finish) {
          chain.finishes.push(
            withProductionEvidence(finish, row.confirmed_production)
          );
        }
        if (event && !deployed && isReopen(before, board)) {
          chain.reopens.push(event);
        }
      }
      return moves;
    };
    const moves = collect(entries);
    const native = collect(
      entries.filter(
        ([row]) => row.native_lifecycle || row.confirmed_production
      )
    );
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
    const withPulls = (byChain: Map<string, ChainMoves>) =>
      new Map(
        [...byChain].map(([id, chain]) => [
          id,
          { ...chain, finishes: chain.finishes.map(withPull) },
        ])
      );
    return { all: withPulls(moves), native: withPulls(native) };
  });
