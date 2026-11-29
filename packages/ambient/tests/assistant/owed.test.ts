import { describe, expect, test } from "bun:test";
import type { Owed, Verdict } from "@avazal/schema/ambient/verdict";
import { isOwed, type OwedAfter } from "../../src/domain/assistant/owed";

const verdict = (owed: Owed | null): Verdict => ({
  priority: "attention",
  type: "request",
  reason: "direct_ask",
  owed,
});

const after = (fields: Partial<OwedAfter> = {}): OwedAfter => ({
  answered: false,
  claim: "nobody",
  teamReplied: false,
  viewerReplied: false,
  ...fields,
});

describe("isOwed", () => {
  test.each([
    "direct",
    "thread",
    "customer",
  ] as const)("an open %s ask is owed", (owed) => {
    expect(isOwed(verdict(owed), after())).toBe(true);
  });

  test("a verdict with nothing owed never is", () => {
    expect(isOwed(verdict(null), after())).toBe(false);
  });

  test.each([
    "direct",
    "thread",
    "customer",
  ] as const)("a %s ask the viewer already replied to is cleared", (owed) => {
    expect(isOwed(verdict(owed), after({ viewerReplied: true }))).toBe(false);
  });

  test("a teammate's reply to a customer clears it for the whole team", () => {
    expect(isOwed(verdict("customer"), after({ teamReplied: true }))).toBe(
      false
    );
  });

  test.each([
    "direct",
    "thread",
  ] as const)("a teammate's reply leaves a %s ask owed to the viewer", (owed) => {
    expect(isOwed(verdict(owed), after({ teamReplied: true }))).toBe(true);
  });

  test("a later message that answers it clears it", () => {
    expect(isOwed(verdict("thread"), after({ answered: true }))).toBe(false);
  });

  test("OW-15: an ask claimed by someone else is not the viewer's", () => {
    expect(isOwed(verdict("direct"), after({ claim: "someone_else" }))).toBe(
      false
    );
  });

  test("OW-16: a claimed customer ask stays owed to the claimer", () => {
    expect(isOwed(verdict("customer"), after({ claim: "viewer" }))).toBe(true);
    expect(isOwed(verdict("customer"), after({ claim: "someone_else" }))).toBe(
      false
    );
  });
});
