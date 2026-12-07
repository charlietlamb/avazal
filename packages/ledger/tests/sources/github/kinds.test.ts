import { describe, expect, test } from "bun:test";
import { Option } from "effect";
import { pullKind } from "../../../src/sources/github/kinds";

describe("pullKind", () => {
  test.each([
    ["opened", undefined, "opened"],
    ["reopened", false, "reopened"],
    ["converted_to_draft", false, "drafted"],
    ["ready_for_review", false, "ready"],
    ["edited", false, "edited"],
    ["closed", false, "closed"],
    ["closed", true, "merged"],
  ] as const)("%p (merged %p) is %p", (action, merged, kind) => {
    expect(pullKind(action, merged)).toEqual(Option.some(kind));
  });

  test("an unknown action has no kind", () => {
    expect(pullKind("locked", false)).toEqual(Option.none());
  });
});
