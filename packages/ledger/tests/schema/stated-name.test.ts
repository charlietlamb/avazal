import { describe, expect, test } from "bun:test";
import { statedName } from "../../src/schema/stated-name";

describe("stated names", () => {
  test("an actor's own name wins over an author name", () => {
    expect(statedName({ actorName: "Maya", authorName: "Dan" })).toBe("Maya");
  });

  test("an author-only event is named by its author", () => {
    expect(statedName({ authorName: "Dan Okafor" })).toBe("Dan Okafor");
    expect(statedName({ actorName: "", authorName: "Dan Okafor" })).toBe(
      "Dan Okafor"
    );
  });

  test("no stated name reads as none", () => {
    expect(statedName({ actorName: 7 })).toBeUndefined();
    expect(statedName(undefined)).toBeUndefined();
  });
});
