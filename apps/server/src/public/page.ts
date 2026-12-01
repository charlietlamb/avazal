import { createHash } from "node:crypto";
import {
  InvalidCursor,
  PAGE_LIMIT_DEFAULT,
  type Page,
  type PageRequest,
} from "@avazal/schema/public/page";
import { Effect, Either, Schema } from "effect";
import { delegateWith } from "./delegate";
import type { InternalClient } from "./internal-api";

type KeyPart = string | number;
type Filtered = PageRequest & Readonly<Record<string, unknown>>;
export type Key = readonly KeyPart[];

export interface Keyset<A> {
  readonly key: (item: A) => Key;
  readonly order: readonly ("asc" | "desc")[];
}

export interface Pager {
  readonly after: Key | undefined;
  readonly limit: number;
  readonly page: <A>(
    rows: readonly A[],
    key: (item: A) => Key,
    more?: boolean
  ) => Page<A>;
  readonly ranked: <A>(items: readonly A[]) => Page<A>;
  readonly slice: <A>(items: readonly A[], keyset: Keyset<A>) => Page<A>;
}

const CursorFields = Schema.Struct({
  f: Schema.String,
  k: Schema.Array(Schema.Union(Schema.String, Schema.Number)),
});
const Cursor = Schema.compose(
  Schema.StringFromBase64Url,
  Schema.parseJson(CursorFields)
);
const encodeCursor = Schema.encodeSync(Cursor);
const decodeCursor = Schema.decodeUnknownEither(Cursor);

const sortedKeys = (_: string, value: unknown) =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? Object.fromEntries(
        Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))
      )
    : value;

const fingerprint = (operation: string, request: Filtered) => {
  const { cursor: _cursor, limit: _limit, ...filters } = request;
  return createHash("sha256")
    .update(`${operation}\n${JSON.stringify(filters, sortedKeys)}`)
    .digest("base64url")
    .slice(0, 16);
};

const comparePart = (a: KeyPart, b: KeyPart) => {
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
};

const compareKeys =
  (order: Keyset<unknown>["order"]) =>
  (a: Key, b: Key): number => {
    for (const [index, direction] of order.entries()) {
      const left = a[index];
      const right = b[index];
      if (left === undefined || right === undefined) {
        return 0;
      }
      const result = comparePart(left, right);
      if (result !== 0) {
        return direction === "asc" ? result : -result;
      }
    }
    return 0;
  };

const invalid = new InvalidCursor({
  message:
    "This cursor is not valid for this request. Pass the nextCursor from the previous page with the same filters, or omit cursor to start again.",
});

const keyOf = (encoded: string, filters: string) =>
  Either.flatMap(decodeCursor(encoded), (cursor) =>
    cursor.f === filters ? Either.right(cursor.k) : Either.left(invalid)
  ).pipe(Either.mapLeft(() => invalid));

export const openPage = (
  operation: string,
  request: Filtered
): Effect.Effect<Pager, InvalidCursor> =>
  Effect.gen(function* () {
    const filters = fingerprint(operation, request);
    const limit = request.limit ?? PAGE_LIMIT_DEFAULT;
    const after =
      request.cursor === undefined
        ? undefined
        : yield* keyOf(request.cursor, filters);
    const page: Pager["page"] = (rows, key, more) => {
      const items = rows.slice(0, limit);
      const last = items.at(-1);
      const next = (more ?? rows.length > limit) && last !== undefined;
      return {
        items,
        nextCursor: next ? encodeCursor({ f: filters, k: key(last) }) : null,
      };
    };
    const slice: Pager["slice"] = (items, keyset) => {
      const compare = compareKeys(keyset.order);
      const keyed = items
        .map((item) => ({ item, key: keyset.key(item) }))
        .sort((a, b) => compare(a.key, b.key));
      const rest =
        after === undefined
          ? keyed
          : keyed.filter((entry) => compare(entry.key, after) > 0);
      const result = page(rest.slice(0, limit + 1), (entry) => entry.key);
      return {
        items: result.items.map((entry) => entry.item),
        nextCursor: result.nextCursor,
      };
    };
    const ranked: Pager["ranked"] = (items) => {
      const result = slice(
        items.map((item, rank) => ({ item, rank })),
        {
          key: (entry: { readonly rank: number }) => [entry.rank],
          order: ["asc"],
        }
      );
      return {
        items: result.items.map((entry) => entry.item),
        nextCursor: result.nextCursor,
      };
    };
    return { after, limit, page, ranked, slice };
  });

export const paginate = <A, E>(
  operation: string,
  request: Filtered,
  keyset: Keyset<A>,
  call: (client: InternalClient) => Effect.Effect<readonly A[], E>
) =>
  Effect.flatMap(openPage(operation, request), (pager) =>
    delegateWith(call, (items) => pager.slice(items, keyset))
  );

export const paginateRanked = <A, E>(
  operation: string,
  request: Filtered,
  call: (client: InternalClient) => Effect.Effect<readonly A[], E>
) =>
  Effect.flatMap(openPage(operation, request), (pager) =>
    delegateWith(call, (items) => pager.ranked(items))
  );

export const paginateFrom = <R, A, E, X extends object>(
  operation: string,
  request: Filtered,
  call: (client: InternalClient) => Effect.Effect<R, E>,
  split: (result: R) => readonly [items: readonly A[], extra: X]
) =>
  Effect.flatMap(openPage(operation, request), (pager) =>
    delegateWith(call, (result) => {
      const [items, extra] = split(result);
      return { ...extra, ...pager.ranked(items) };
    })
  );

type CursorPage<A, X> = X & {
  readonly items: readonly A[];
  readonly nextCursor: string | null;
};

const FIRST_PAGE = "";

/* Pages through an upstream that hands out its own cursors, resuming mid-page when limit is smaller than the upstream page. */
export const paginateCursor = <A, E, X extends object = object>(
  operation: string,
  request: Filtered,
  call: (
    client: InternalClient,
    cursor: string | undefined
  ) => Effect.Effect<CursorPage<A, X>, E>
) =>
  Effect.flatMap(openPage(operation, request), (pager) => {
    const [cursor = FIRST_PAGE, offset = 0] = pager.after ?? [];
    return delegateWith(
      (client) =>
        call(client, cursor === FIRST_PAGE ? undefined : String(cursor)),
      ({ items, nextCursor, ...extra }) => {
        const resume = (index: number): Key =>
          index < items.length
            ? [cursor, index]
            : [nextCursor ?? FIRST_PAGE, 0];
        const rows = items
          .map((item, index) => ({ item, next: resume(index + 1) }))
          .slice(Number(offset));
        const page = pager.page(
          rows,
          (row) => row.next,
          rows.length > pager.limit || nextCursor !== null
        );
        return {
          ...extra,
          items: page.items.map((row) => row.item),
          nextCursor: page.nextCursor,
        };
      }
    );
  });

export const timeOf = (date: Date | null | undefined) => date?.getTime() ?? 0;
