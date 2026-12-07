import { describe, expect, test } from "bun:test";
import { Schema } from "effect";
import { searchParams } from "@/ledger/lib/search-params";

const validate = searchParams({
  q: Schema.String,
  range: Schema.Literal("today", "week"),
  people: Schema.Array(Schema.String),
});

describe("searchParams", () => {
  test("overrides invalid values so the raw param never leaks through", () => {
    const search = validate({ range: "nonsense", q: "deploy" });
    expect(Object.hasOwn(search, "range")).toBe(true);
    expect({ ...{ range: "nonsense" }, ...search }.range).toBeUndefined();
    expect(search.q).toBe("deploy");
  });

  test("keeps numeric searches as text", () => {
    expect(validate({ q: 123, people: [42, "ana"] })).toEqual({
      q: "123",
      range: undefined,
      people: ["42", "ana"],
    });
  });

  test("keeps booleans for boolean fields", () => {
    expect(searchParams({ create: Schema.Boolean })({ create: true })).toEqual({
      create: true,
    });
  });
});
