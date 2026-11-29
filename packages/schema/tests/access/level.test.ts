import { describe, expect, it } from "bun:test";
import {
  actionLevel,
  atLeast,
  highest,
  Level,
  lowest,
  requiredLevel,
} from "../../src/access/level";
import { GuardedKind } from "../../src/access/object-ref";

describe("Level", () => {
  it("ranks by literal order", () => {
    expect(Level.literals).toEqual(["view", "reply", "manage"]);
    expect(atLeast("manage", "reply")).toBe(true);
    expect(atLeast("reply", "reply")).toBe(true);
    expect(atLeast("view", "reply")).toBe(false);
  });

  it("picks the highest and the lowest", () => {
    expect(highest("view", "manage")).toBe("manage");
    expect(highest("reply", "view")).toBe("reply");
    expect(lowest("manage", "view")).toBe("view");
    expect(lowest("reply", "manage")).toBe("reply");
  });

  it("maps every guarded kind's actions to a level", () => {
    expect(Object.keys(actionLevel).sort()).toEqual(
      [...GuardedKind.literals].sort()
    );
    expect(requiredLevel("MailThread", "reply")).toBe("reply");
    expect(requiredLevel("ChatConversation", "read")).toBe("view");
    expect(requiredLevel("Contact", "share")).toBe("manage");
  });
});
