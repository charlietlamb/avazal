import { sql } from "drizzle-orm";
import { Effect } from "effect";
import type { WorkId } from "../../schema/ids";
import type { BoardState } from "../../schema/work";
import type { LedgerReader } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { select } from "../../store/store-call";
import { liveAt, visible } from "../../store/visible";
import { headlineOf } from "../../store/work-headline";
import { DEPLOYED } from "../../store/work-headline-repository";
import { pinnedItems } from "../../store/work-pinned";
import type { WorkScope } from "../../store/work-repository";
import { WorkRow } from "../../store/work-row";
import { STATED_TYPE_PREFIX, typedLifecycle } from "../../work/lifecycle-state";
import { type Finish, finishOf } from "../finish";
import { eventsById } from "./events-by-id";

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
        where e.subject = w.anchor and ${visible(scope.orgId, scope.asOfSeq)}
          and (e.type = any(${textArray(typedLifecycle)}) or starts_with(e.type, ${STATED_TYPE_PREFIX}))
        union all
        select null, null, null, e.id, e.type, e.seq
        from ledger.work_members m
        join ledger.events e on e.org_id = m.org_id and e.subject = m.subject
        where m.org_id = w.org_id and m.work_id = w.id and m.kind in ('part_of', 'touches')
          and ${liveAt("m", scope.asOfSeq)} and e.type = ${DEPLOYED}
          and ${visible(scope.orgId, scope.asOfSeq)}
      ) c on true
      where w.id = any(${textArray(chains)})
      order by c.seq`
  );

export const chainFinishes = (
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
    const finishes = new Map<string, Finish[]>();
    const boards = new Map<string, BoardState>();
    for (const row of rows) {
      const event = events.get(row.deploy_id ?? row.head_id ?? "");
      const { board } = yield* headlineOf(scope.orgId, row);
      const moved = row.deploy_id !== undefined || boards.get(row.id) !== board;
      if (row.deploy_id === undefined) {
        boards.set(row.id, board);
      }
      const finish =
        event && finishOf(board, event, row.deploy_type === DEPLOYED);
      if (moved && finish) {
        finishes.set(row.id, [...(finishes.get(row.id) ?? []), finish]);
      }
    }
    return finishes;
  });
