import { Clock, Effect, Option } from "effect";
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
import { shows } from "../sensitivity";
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
  readonly hidden: number;
  readonly items: readonly InboxItem[];
}

interface Found {
  readonly asks: readonly ViewerAsk[];
  readonly facts: readonly AskFacts[];
}

export const makeInboxItems = (
  db: LedgerDb,
  maxAsks: number,
  shareMs: number
) => {
  const shared = makeSharedResult<Found, StoreUnavailable>(shareMs);

  const found = (scope: WorkScope, person: PersonId, filter: AskFilter) =>
    Effect.flatMap(viewerAsks(db, scope, person, filter), (drafted) =>
      Effect.map(
        askFacts(db, scope, drafted),
        (facts): Found => ({ asks: drafted.asks, facts })
      )
    );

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
        const marked = itemOf(fact, marks.get(fact.ask.id), now);
        const item = unhidden
          ? Option.orElse(marked, () => itemOf(fact, undefined, now))
          : marked;
        return Option.toArray(
          Option.map(item, (shownItem) => ({
            item: shownItem,
            kept: shownItem.stage !== "needsYou" || keep(fact),
          }))
        );
      });
      const items = shown.flatMap(({ item, kept }) => (kept ? [item] : []));
      return { asks, items, hidden: shown.length - items.length };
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
        return { items: [], hidden: 0 } satisfies Tuned;
      }
      const since = new Date((yield* Clock.currentTimeMillis) - ASK_WINDOW_MS);
      const filter = { since, limit: maxAsks };
      const window = found(scope, person, filter);
      const { items, hidden } = yield* itemsOf(
        scope,
        person,
        filter,
        false,
        tuned(scope.orgId, person),
        shareMs === 0
          ? window
          : shared(
              [scope.orgId, scope.viewer, person, scope.asOfSeq].join("|"),
              window
            )
      );
      return { items, hidden } satisfies Tuned;
    });

  return { itemsOf, inWindow };
};
