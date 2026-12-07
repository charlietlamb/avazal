import { Clock, Effect, Option } from "effect";
import { ASK_WINDOW_MS } from "../../asks/ask-window";
import type { StoreUnavailable } from "../../schema/errors";
import type { PersonId } from "../../schema/ids";
import type { InboxItem } from "../../schema/inbox";
import type { LedgerDb } from "../../store/ledger-db";
import type { ViewerShape } from "../../store/viewer";
import type { WorkScope } from "../../store/work-repository";
import type { AskFacts } from "../facts";
import { itemOf } from "../item-of";
import { shows } from "../sensitivity";
import { askFacts } from "./ask-facts-repository";
import { readMarks } from "./marks-repository";
import { readSettings } from "./settings-repository";
import { type AskFilter, viewerAsks } from "./viewer-asks-repository";

type Keep = Effect.Effect<(fact: AskFacts) => boolean, StoreUnavailable>;

const KEEP_ALL: Keep = Effect.succeed(() => true);

interface Tuned {
  readonly hidden: number;
  readonly items: readonly InboxItem[];
}

export const makeInboxItems = (db: LedgerDb, maxAsks: number) => {
  const itemsOf = (
    scope: WorkScope,
    person: PersonId,
    filter: AskFilter,
    unhidden = false,
    keeping: Keep = KEEP_ALL
  ) =>
    Effect.gen(function* () {
      const now = yield* Clock.currentTimeMillis;
      const asks = yield* viewerAsks(db, scope, person, filter);
      const ids = asks.map(({ ask }) => ask.id);
      const [facts, marks, keep] = yield* Effect.all(
        [
          askFacts(db, scope, asks),
          readMarks(db, { scope, person }, ids),
          keeping,
        ],
        { concurrency: "unbounded" }
      );
      const found = facts.flatMap((fact) => {
        const marked = itemOf(fact, marks.get(fact.ask.id), now);
        const item = unhidden
          ? Option.orElse(marked, () => itemOf(fact, undefined, now))
          : marked;
        return Option.toArray(
          Option.map(item, (shown) => ({
            item: shown,
            kept: shown.stage !== "needsYou" || keep(fact),
          }))
        );
      });
      const items = found.flatMap(({ item, kept }) => (kept ? [item] : []));
      return { asks, items, hidden: found.length - items.length };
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
      const { items, hidden } = yield* itemsOf(
        scope,
        person,
        { since, limit: maxAsks },
        false,
        tuned(scope.orgId, person)
      );
      return { items, hidden } satisfies Tuned;
    });

  return { itemsOf, inWindow };
};
