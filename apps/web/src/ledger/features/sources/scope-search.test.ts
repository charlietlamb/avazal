import { expect, test } from "bun:test";
import type { ScopeItem } from "@/ledger/features/sources/scope-item";
import {
  isSearching,
  searchScopes,
} from "@/ledger/features/sources/scope-search";

const item = (name: string, selected = false): ScopeItem => ({
  id: name,
  name,
  selected,
});

const ITEMS = [
  item("autumn-openfunnel"),
  item("general"),
  item("eng-general", true),
  item("open-source"),
  item("design", true),
];

const names = (query: string) =>
  searchScopes(ITEMS, query).map(({ name }) => name);

test("an empty search pins chosen items first and keeps the rest in order", () => {
  expect(names("")).toEqual([
    "eng-general",
    "design",
    "autumn-openfunnel",
    "general",
    "open-source",
  ]);
});

test("prefix matches rank above word starts, which rank above anywhere else", () => {
  expect(names("gen")).toEqual(["general", "eng-general"]);
  expect(names("open")).toEqual(["open-source", "autumn-openfunnel"]);
  expect(names("funnel")).toEqual(["autumn-openfunnel"]);
});

test("matching ignores the leading #, case and surrounding space", () => {
  expect(names("  #GEN ")).toEqual(["general", "eng-general"]);
  expect(isSearching("#")).toBe(false);
  expect(names("#")).toHaveLength(ITEMS.length);
});

test("nothing matches an unknown name", () => {
  expect(names("billing")).toEqual([]);
});
