import { describe, expect, test } from "bun:test";
import { PUBLIC_OPERATIONS } from "@avazal/schema/public/catalog";
import { Effect, Either } from "effect";
import { type Keyset, openPage } from "../../src/public/page";

const LIST_PATH = /\.(list|search|query|replies)$/;

interface Row {
  readonly at: number;
  readonly id: string;
}

const ROWS: readonly Row[] = Array.from({ length: 7 }, (_, index) => ({
  at: Math.floor(index / 2),
  id: `row_${index}`,
}));

const NEWEST_FIRST: Keyset<Row> = {
  key: (row) => [row.at, row.id],
  order: ["desc", "asc"],
};

const open = (request: { cursor?: string; limit?: number; q?: string }) =>
  Effect.runSync(Effect.either(openPage("rows.list", request)));

const pageThrough = (limit: number) => {
  const seen: Row[] = [];
  let cursor: string | undefined;
  for (;;) {
    const pager = Either.getOrThrow(open({ cursor, limit }));
    const page = pager.slice(ROWS, NEWEST_FIRST);
    seen.push(...page.items);
    if (page.nextCursor === null) {
      return seen;
    }
    cursor = page.nextCursor;
  }
};

describe("public pagination", () => {
  test("walks every row once in a stable order across page sizes", () => {
    const expected = [...ROWS]
      .sort((a, b) => b.at - a.at || a.id.localeCompare(b.id))
      .map((row) => row.id);
    for (const limit of [1, 2, 3, 7, 50]) {
      expect(pageThrough(limit).map((row) => row.id)).toEqual(expected);
    }
  });

  test("ends with a null cursor when the page is full and nothing is left", () => {
    const pager = Either.getOrThrow(open({ limit: ROWS.length }));
    expect(pager.slice(ROWS, NEWEST_FIRST).nextCursor).toBeNull();
  });

  test("rejects cursors from other filters, other operations and garbage", () => {
    const first = Either.getOrThrow(open({ q: "a", limit: 2 }));
    const cursor = first.slice(ROWS, NEWEST_FIRST).nextCursor ?? "";
    const otherOperation = Effect.runSync(
      Effect.either(openPage("other.list", { q: "a", cursor }))
    );

    expect(Either.isRight(open({ q: "a", cursor, limit: 5 }))).toBe(true);
    expect(Either.isLeft(open({ q: "b", cursor }))).toBe(true);
    expect(Either.isLeft(otherOperation)).toBe(true);
    expect(Either.isLeft(open({ cursor: "not-a-cursor" }))).toBe(true);
  });

  test("ranked results page by position", () => {
    const ids = ROWS.map((row) => row.id);
    const first = Either.getOrThrow(open({ limit: 4 })).ranked(ids);
    const second = Either.getOrThrow(
      open({ cursor: first.nextCursor ?? "", limit: 4 })
    ).ranked(ids);

    expect([...first.items, ...second.items]).toEqual(ids);
    expect(second.nextCursor).toBeNull();
  });

  test("every list operation shares the cursor contract", () => {
    const lists = PUBLIC_OPERATIONS.filter((operation) => operation.paginated);
    const unpaged = PUBLIC_OPERATIONS.filter(
      (operation) => !operation.paginated && LIST_PATH.test(operation.path)
    );

    expect(unpaged.map((operation) => operation.path)).toEqual([]);
    for (const operation of lists) {
      const input = operation.inputSchema as {
        properties: Record<string, unknown>;
      };
      const output = operation.outputSchema as {
        properties: Record<string, unknown>;
        required: string[];
      };
      expect(Object.keys(input.properties)).toEqual(
        expect.arrayContaining(["cursor", "limit"])
      );
      expect(output.required).toEqual(
        expect.arrayContaining(["items", "nextCursor"])
      );
    }
  });
});
