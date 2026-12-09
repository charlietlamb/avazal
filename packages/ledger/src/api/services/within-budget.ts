import { HttpServerRequest } from "@effect/platform";
import { Effect } from "effect";
import type { LedgerEvent } from "../../schema/ledger-event";
import {
  BUDGET_HEADER,
  BUDGET_TOKENS,
  clipText,
  fits,
  ITEM_BUDGET,
  TRIMMED_TEXT,
  tokensOf,
} from "../budget";
import { tailStart } from "./check-groups";

type Hinted<A> = A & { readonly hint?: string };

const PAGE_CUT =
  "This page was cut to stay under the response budget; narrow the query or pass nextCursor for more.";

const MORE =
  "More results exist beyond this page; pass nextCursor to read them.";

export const withMore = <P extends object>(page: Hinted<P>): Hinted<P> =>
  page.hint === undefined &&
  "nextCursor" in page &&
  typeof page.nextCursor === "string"
    ? { ...page, hint: MORE }
    : page;

const DATA_OMITTED =
  "Its data is too large for one response and is omitted; the source system holds the full record.";

const withoutData = ({ data: _, ...event }: LedgerEvent): LedgerEvent => event;

export const trimmed = (event: LedgerEvent): LedgerEvent => {
  const short =
    event.text === undefined || event.text.length <= TRIMMED_TEXT
      ? event
      : { ...event, text: clipText(event.text, TRIMMED_TEXT) };
  return tokensOf(short) <= ITEM_BUDGET ? short : withoutData(short);
};

export const trimmedOne = (event: LedgerEvent): Hinted<LedgerEvent> => {
  const short = trimmed(event);
  return short.data === event.data ? short : { ...short, hint: DATA_OMITTED };
};

const cutWithin = <P extends object, E, R>(
  limit: number,
  fetch: (limit: number) => Effect.Effect<P, E, R>
): Effect.Effect<Hinted<P>, E, R> =>
  Effect.flatMap(fetch(limit), (page) =>
    fits(page) || limit <= 1
      ? Effect.succeed(page)
      : Effect.map(
          cutWithin(Math.floor(limit / 2), fetch),
          (smaller): Hinted<P> => ({ ...smaller, hint: PAGE_CUT })
        )
  );

export const pageWithin = <P extends object, E, R>(
  limit: number,
  fetch: (limit: number) => Effect.Effect<P, E, R>
) =>
  Effect.flatMap(
    HttpServerRequest.HttpServerRequest,
    ({ headers }): Effect.Effect<Hinted<P>, E, R> =>
      headers[BUDGET_HEADER] === BUDGET_TOKENS
        ? Effect.map(cutWithin(limit, fetch), withMore)
        : fetch(limit)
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

export const leadOf = (count: number, lead: number) =>
  Math.min(Math.max(lead, 1), count);

export const edgesWithin = (lead: number) =>
  within((items, count) => {
    const head = leadOf(count, lead);
    return count === 0 || count >= items.length
      ? items.slice(0, count)
      : [
          ...items.slice(0, head),
          ...items.slice(tailStart(items, head, items.length - count + head)),
        ];
  }, "first and latest");
