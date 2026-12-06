import { Array as Arr, Clock, Effect, Order } from "effect";
import type { InboxItem, WaitingRow } from "../../schema/inbox";
import { MAX_WAITING_ROWS } from "../../schema/work-get";
import type { LedgerReader } from "../../store/ledger-db";
import type { WorkScope } from "../../store/work-repository";
import { itemOf } from "../item-of";
import { inboxOrder } from "../priority";
import { askFacts } from "./ask-facts-repository";
import { chainAsks } from "./viewer-asks-repository";

const SHOWN = ["needsYou", "waiting"] as const;

type Staged = Pick<WaitingRow, "ask" | "lastAskedAt" | "shownAs" | "stage">;

const isShown = (stage: string): stage is (typeof SHOWN)[number] =>
  (SHOWN as readonly string[]).includes(stage);

const waitingOrder: Order.Order<Staged> = Order.combine(
  Order.mapInput(Order.number, (row: Staged) =>
    SHOWN.findIndex((stage) => stage === row.stage)
  ),
  inboxOrder
);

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
    const asks = yield* chainAsks(db, scope, roots, MAX_WAITING_ROWS);
    const facts = yield* askFacts(db, scope, asks);
    const rows = facts.flatMap((fact) =>
      itemOf(fact, undefined, now).pipe(
        Arr.fromOption,
        Arr.filter((item) => isShown(item.stage)),
        Arr.map((item) => rowOf(item, fact.ask.addressee))
      )
    );
    return Arr.sort(rows, waitingOrder);
  });
