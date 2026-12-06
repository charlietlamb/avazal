import { Clock, Effect, Option } from "effect";
import { ASK_WINDOW_MS } from "../../asks/ask-window";
import type { PersonId } from "../../schema/ids";
import type { InboxItem } from "../../schema/inbox";
import type { LedgerDb } from "../../store/ledger-db";
import type { ViewerShape } from "../../store/viewer";
import type { WorkScope } from "../../store/work-repository";
import { itemOf } from "../item-of";
import { askFacts } from "./ask-facts-repository";
import { readMarks } from "./marks-repository";
import { type AskFilter, viewerAsks } from "./viewer-asks-repository";

export const makeInboxItems = (db: LedgerDb, maxAsks: number) => {
  const itemsOf = (
    scope: WorkScope,
    person: PersonId,
    filter: AskFilter,
    unhidden = false
  ) =>
    Effect.gen(function* () {
      const now = yield* Clock.currentTimeMillis;
      const asks = yield* viewerAsks(db, scope, person, filter);
      const ids = asks.map(({ ask }) => ask.id);
      const [facts, marks] = yield* Effect.all(
        [askFacts(db, scope, asks), readMarks(db, { scope, person }, ids)],
        { concurrency: "unbounded" }
      );
      const items = facts.flatMap((fact) => {
        const marked = itemOf(fact, marks.get(fact.ask.id), now);
        return Option.toArray(
          unhidden
            ? Option.orElse(marked, () => itemOf(fact, undefined, now))
            : marked
        );
      });
      return { asks, items };
    });

  const inWindow = (viewer: ViewerShape, scope: WorkScope) =>
    Effect.gen(function* () {
      const { person } = viewer;
      if (person === undefined) {
        return [] as readonly InboxItem[];
      }
      const since = new Date((yield* Clock.currentTimeMillis) - ASK_WINDOW_MS);
      const { items } = yield* itemsOf(scope, person, {
        since,
        limit: maxAsks,
      });
      return items;
    });

  return { itemsOf, inWindow };
};
