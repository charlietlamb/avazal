import { Array as Arr, Clock, Effect, Order } from "effect";
import type { InboxItem, Stage, WaitingRow } from "../../schema/inbox";
import { MAX_WAITING_ROWS } from "../../schema/work-get";
import type { LedgerReader } from "../../store/ledger-db";
import type { WorkScope } from "../../store/work-repository";
import { itemOf } from "../item-of";
import { rankOf, rankOrder } from "../priority";
import { askFacts } from "./ask-facts-repository";
import { chainAsks } from "./viewer-asks-repository";

const SHOWN: readonly Stage[] = ["needsYou", "waiting"];

const ASK_WINDOW = MAX_WAITING_ROWS * 5;

const waitingOrder = Order.mapInput(rankOrder, (row: WaitingRow) => ({
  ...rankOf(row),
  rank: SHOWN.indexOf(row.stage),
}));

const rowOf = (
  { ask, kind, stage, shownAs, title, asker, lastAskedAt }: InboxItem,
  addressee: WaitingRow["addressee"]
): WaitingRow => ({
  ask,
  kind,
  stage,
  ...(shownAs === undefined ? {} : { shownAs }),
  title,
  asker,
  lastAskedAt,
  addressee,
});

export const waitingRows = (
  db: LedgerReader,
  scope: WorkScope,
  roots: readonly string[]
) =>
  Effect.gen(function* () {
    const now = yield* Clock.currentTimeMillis;
    const asks = yield* chainAsks(db, scope, roots, ASK_WINDOW);
    const facts = yield* askFacts(db, scope, asks);
    const rows = facts.flatMap((fact) =>
      itemOf(fact, undefined, now).pipe(
        Arr.fromOption,
        Arr.filter((item) => SHOWN.includes(item.stage)),
        Arr.map((item) => rowOf(item, fact.ask.addressee))
      )
    );
    return Arr.take(Arr.sort(rows, waitingOrder), MAX_WAITING_ROWS);
  });
