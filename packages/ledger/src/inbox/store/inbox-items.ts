import { Array as Arr, Clock, Effect, Option, Order } from "effect";
import { ASK_WINDOW_MS } from "../../asks/ask-window";
import type { StoreUnavailable } from "../../schema/errors";
import type { PersonId } from "../../schema/ids";
import type { InboxItem } from "../../schema/inbox";
import type { LedgerDb } from "../../store/ledger-db";
import { makeSharedResult } from "../../store/shared-result";
import type { ViewerShape } from "../../store/viewer";
import type { WorkScope } from "../../store/work-repository";
import type { AskFacts } from "../facts";
import { itemOf } from "../item-of";
import { rankOf, rankOrder } from "../priority";
import { shows } from "../sensitivity";
import { keptJudgments } from "../stage";
import { askFacts } from "./ask-facts-repository";
import { readMarks } from "./marks-repository";
import { readSettings } from "./settings-repository";
import {
  type AskFilter,
  type ViewerAsk,
  viewerAsks,
} from "./viewer-asks-repository";

type Keep = Effect.Effect<(fact: AskFacts) => boolean, StoreUnavailable>;

const KEEP_ALL: Keep = Effect.succeed(() => true);

interface Tuned {
  readonly followUps: ReadonlySet<InboxItem["ask"]>;
  readonly hidden: number;
  readonly items: readonly InboxItem[];
}

interface Found {
  readonly asks: readonly ViewerAsk[];
  readonly facts: readonly AskFacts[];
}

const chainPriority = ({ action, stage, reason }: InboxItem) => {
  if (stage === "done") {
    return 4;
  }
  if (action === "openPr") {
    return 3;
  }
  if (stage === "waiting") {
    return 2;
  }
  return reason === "issue" ? 1 : 0;
};

const onePerChain = ({ items, followUps }: Tuned) => {
  const seen = new Set<NonNullable<InboxItem["chain"]>["id"]>();
  const order = Order.combine(
    Order.mapInput(Order.number, chainPriority),
    Order.mapInput(rankOrder, (item: InboxItem) =>
      rankOf(item, followUps.has(item.ask))
    )
  );
  return Arr.sort(items, order).filter(({ chain }) => {
    if (chain === undefined) {
      return true;
    }
    if (seen.has(chain.id)) {
      return false;
    }
    seen.add(chain.id);
    return true;
  });
};

export const makeInboxItems = (db: LedgerDb, maxAsks: number) => {
  const found = (scope: WorkScope, person: PersonId, filter: AskFilter) =>
    Effect.flatMap(viewerAsks(db, scope, person, filter), (drafted) =>
      Effect.map(
        askFacts(db, scope, drafted),
        (facts): Found => ({ asks: drafted.asks, facts })
      )
    );

  const shared = makeSharedResult<
    Found,
    StoreUnavailable,
    Effect.Effect.Context<ReturnType<typeof found>>
  >();

  const itemsOf = (
    scope: WorkScope,
    person: PersonId,
    filter: AskFilter,
    unhidden = false,
    keeping: Keep = KEEP_ALL,
    facts = found(scope, person, filter)
  ) =>
    Effect.gen(function* () {
      const now = yield* Clock.currentTimeMillis;
      const [{ asks, facts: all }, keep] = yield* Effect.all([facts, keeping], {
        concurrency: "unbounded",
      });
      const marks = yield* readMarks(
        db,
        { scope, person },
        asks.map(({ ask }) => ask.id)
      );
      const shown = all.flatMap((fact) => {
        const mark = marks.get(fact.ask.id);
        const keptSeq = mark?.keptSeq;
        const { keptAnswer, keptTell, replayed } = keptJudgments(fact, mark);
        const projected =
          keptSeq !== undefined && fact.afterKeep !== undefined
            ? { ...fact, afterKeep: () => replayed }
            : fact;
        const marked = itemOf(projected, mark, now);
        const keptJudgment = keptAnswer || keptTell || replayed !== undefined;
        const effective = Option.isSome(marked) ? (replayed ?? fact) : fact;
        const item = unhidden
          ? Option.orElse(marked, () => itemOf(fact, undefined, now))
          : marked;
        return Option.toArray(
          Option.map(item, (shownItem) => ({
            item: shownItem,
            followUp:
              shownItem.shownAs === "tell" && effective.customerUpdate === true,
            kept: shownItem.stage !== "needsYou" || keptJudgment || keep(fact),
          }))
        );
      });
      const kept = shown.filter((row) => row.kept);
      return {
        asks,
        items: kept.map(({ item }) => item),
        followUps: new Set(
          kept.flatMap(({ item, followUp }) => (followUp ? [item.ask] : []))
        ),
        hidden: shown.length - kept.length,
      };
    });

  const tuned = (orgId: string, person: PersonId): Keep =>
    Effect.map(
      readSettings(db, orgId, person),
      (tuning) => (fact) =>
        shows(tuning, fact.ask.event.type, fact.rating ?? {})
    );

  const inWindow = (viewer: ViewerShape, scope: WorkScope) =>
    Effect.gen(function* () {
      const { person } = viewer;
      if (person === undefined) {
        return {
          items: [],
          followUps: new Set<InboxItem["ask"]>(),
          hidden: 0,
        } satisfies Tuned;
      }
      const since = new Date((yield* Clock.currentTimeMillis) - ASK_WINDOW_MS);
      const filter = { since, limit: maxAsks };
      const window = found(scope, person, filter);
      const shown = yield* itemsOf(
        scope,
        person,
        filter,
        false,
        tuned(scope.orgId, person),
        shared(
          JSON.stringify([scope.orgId, scope.viewer, person, scope.asOfSeq]),
          window
        )
      );
      return { ...shown, items: onePerChain(shown) } satisfies Tuned;
    });

  return { itemsOf, inWindow };
};
