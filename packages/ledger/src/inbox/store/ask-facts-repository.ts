import { sql } from "drizzle-orm";
import { Effect, Schema } from "effect";
import { WorkId } from "../../schema/ids";
import type { AskChain } from "../../schema/inbox";
import type { BoardState } from "../../schema/work";
import type { LedgerReader } from "../../store/ledger-db";
import { textArray } from "../../store/pg-array";
import { select } from "../../store/store-call";
import { visibleAnchor } from "../../store/visible";
import { headlineOf } from "../../store/work-headline";
import {
  DEPLOYED,
  headlineColumns,
  headlineJoin,
} from "../../store/work-headline-repository";
import { pinnedItems } from "../../store/work-pinned";
import { visibleWorkMember } from "../../store/work-populated";
import type { WorkScope } from "../../store/work-repository";
import { WorkRow } from "../../store/work-row";
import type { AskFacts } from "../facts";
import { type Finish, finishOf } from "../finish";
import { eventsById } from "./events-by-id";
import type { ViewerAsk } from "./viewer-asks-repository";

const ChainRow = Schema.Struct({ root: Schema.String, ...WorkRow.fields });
type ChainRow = typeof ChainRow.Type;

interface ChainNow {
  readonly board: BoardState;
  readonly chain: AskChain;
  readonly deployed: boolean;
  readonly finishedBy?: string;
  readonly root: string;
}

interface Chained {
  readonly chain: AskChain;
  readonly finish?: Finish;
}

const chainRows = (db: LedgerReader, scope: WorkScope, roots: string[]) =>
  select(
    db,
    ChainRow,
    sql`select m.subject as root, w.id, w.state, ${visibleAnchor(scope.orgId, scope.asOfSeq, sql`w.anchor`)} as anchor,
        w.merged_into, w.opened_at, w.last_at, ${headlineColumns}
      from ledger.work_members m
      join ${pinnedItems(scope)} w on w.org_id = m.org_id and w.id = m.work_id
      ${headlineJoin(scope.orgId, scope.asOfSeq)}
      where m.org_id = ${scope.orgId} and m.subject = any(${textArray(roots)})
        and m.kind = 'part_of' and ${visibleWorkMember(scope)}`
  );

const chainNow = (orgId: string, row: ChainRow) =>
  Effect.map(headlineOf(orgId, row), ({ key, title, board }): ChainNow => {
    const deployed = row.deploy_type === DEPLOYED;
    const finishedBy = deployed ? row.deploy_id : row.head_id;
    return {
      root: row.root,
      chain: { id: WorkId.make(row.id), key, title },
      board,
      deployed,
      ...(finishedBy === undefined ? {} : { finishedBy }),
    };
  });

const chainsOf = (db: LedgerReader, scope: WorkScope, roots: string[]) =>
  Effect.gen(function* () {
    const rows = yield* chainRows(db, scope, roots);
    const chains = yield* Effect.forEach(rows, (row) =>
      chainNow(scope.orgId, row)
    );
    const events = yield* eventsById(
      db,
      scope,
      chains.flatMap(({ finishedBy }) => (finishedBy ? [finishedBy] : []))
    );
    return new Map(
      chains.map(({ root, chain, board, deployed, finishedBy }) => {
        const event = finishedBy && events.get(finishedBy);
        const finish = event ? finishOf(board, event, deployed) : undefined;
        return [root, { chain, ...(finish ? { finish } : {}) } as Chained];
      })
    );
  });

const factsOf = ({ ask, root }: ViewerAsk, chains: Map<string, Chained>) => {
  const now = chains.get(root);
  const finish =
    now?.finish && now.finish.event.seq > ask.event.seq
      ? { finish: now.finish }
      : {};
  return { ask, ...(now ? { chain: now.chain, ...finish } : {}) } as AskFacts;
};

export const askFacts = (
  db: LedgerReader,
  scope: WorkScope,
  asks: readonly ViewerAsk[]
) =>
  Effect.map(
    chainsOf(db, scope, [...new Set(asks.map(({ root }) => root))]),
    (chains) => asks.map((ask) => factsOf(ask, chains))
  );
