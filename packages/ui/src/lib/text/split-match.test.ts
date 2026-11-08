import { describe, expect, test } from "bun:test";
import { splitMatch } from "@avazal/ui/lib/text/split-match";

describe("splitMatch", () => {
  test("splits around the first case-insensitive match", () => {
    expect(splitMatch("Maya Chen", "ma")).toEqual({
      before: "",
      match: "Ma",
      after: "ya Chen",
    });
    expect(splitMatch("design-team", "TEAM")).toEqual({
      before: "design-",
      match: "team",
      after: "",
    });
  });

  test("keeps the whole text when nothing is typed or nothing matches", () => {
    expect(splitMatch("eng", "")).toEqual({
      before: "eng",
      match: "",
      after: "",
    });
    expect(splitMatch("eng", "zq")).toEqual({
      before: "eng",
      match: "",
      after: "",
    });
  });
});
