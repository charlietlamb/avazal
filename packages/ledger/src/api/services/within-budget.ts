import { Effect } from "effect";
import type { LedgerEvent } from "../../schema/ledger-event";
import { fits, TRIMMED_TEXT } from "../budget";

type Hinted<A> = A & { readonly hint?: string };

const PAGE_CUT =
  "This page was cut to stay under the response budget; narrow the query or pass nextCursor for more.";

export const trimmed = (event: LedgerEvent): LedgerEvent =>
  event.text === undefined || event.text.length <= TRIMMED_TEXT
    ? event
    : { ...event, text: event.text.slice(0, TRIMMED_TEXT) };

export const pageWithin = <P extends object, E, R>(
  limit: number,
  fetch: (limit: number) => Effect.Effect<P, E, R>
): Effect.Effect<Hinted<P>, E, R> =>
  Effect.flatMap(fetch(limit), (page) =>
    fits(page) || limit <= 1
      ? Effect.succeed(page)
      : Effect.map(
          pageWithin(Math.floor(limit / 2), fetch),
          (smaller): Hinted<P> => ({ ...smaller, hint: PAGE_CUT })
        )
  );

type Take = <A>(items: readonly A[], count: number) => readonly A[];

const within =
  (take: Take, which: string) =>
  <A, V extends object>(
    items: readonly A[],
    build: (items: readonly A[]) => V,
    rest: string
  ): Hinted<V> => {
    const fitting = (count: number): readonly A[] =>
      count === 0 || fits(build(take(items, count)))
        ? take(items, count)
        : fitting(Math.floor(count / 2));
    const kept = fitting(items.length);
    return kept.length === items.length
      ? build(items)
      : {
          ...build(kept),
          hint: `Showing the ${which} ${kept.length} of ${items.length}; ${rest}`,
        };
  };

export const firstWithin = within(
  (items, count) => items.slice(0, count),
  "first"
);

export const latestWithin = within(
  (items, count) => items.slice(items.length - count),
  "latest"
);
