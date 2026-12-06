import { describe, expect, test } from "bun:test";
import { workHandlers } from "@/ledger/api/mock/handlers/work-handlers";
import { createStore } from "@/ledger/api/mock/store";
import { toChainsFilter } from "@/ledger/features/chains/filter-chains";
import { rangeStart } from "@/ledger/features/log/log-range";

describe("toChainsFilter", () => {
  test("asks the server for the state, person and range", () => {
    expect(
      toChainsFilter({ state: "shipped", person: "per_1", range: "month" })
    ).toEqual({ board: "shipped", person: "per_1", from: rangeStart("month") });
  });

  test("sends trimmed text search to the server and defaults to this week", () => {
    expect(toChainsFilter({ q: "  login " })).toEqual({
      q: "login",
      from: rangeStart("week"),
    });
    expect(toChainsFilter({ q: "   " })).toEqual({
      from: rangeStart("week"),
    });
  });
});

describe("work.list sample data", () => {
  test("applies the server filters", () => {
    const store = createStore();
    const all = workHandlers["work.list"](store, { limit: 100 }).items;
    const [first] = all;
    const board = first?.board ?? "todo";
    const filtered = workHandlers["work.list"](store, {
      limit: 100,
      board,
    }).items;
    expect(filtered.length).toBeGreaterThan(0);
    expect(filtered.every((item) => item.board === board)).toBe(true);
    const [{ key = "" } = {}] = filtered;
    expect(
      workHandlers["work.list"](store, { limit: 100, q: key.toUpperCase() })
        .items.map((item) => item.key)
        .includes(key)
    ).toBe(true);
    expect(
      workHandlers["work.list"](store, { limit: 100, q: "\u0000nomatch" }).items
    ).toEqual([]);
    expect(
      workHandlers["work.list"](store, {
        limit: 100,
        from: "2999-01-01T00:00:00.000Z",
      }).items
    ).toEqual([]);
  });
});
