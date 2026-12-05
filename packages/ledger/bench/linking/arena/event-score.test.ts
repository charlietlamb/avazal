import { expect, test } from "bun:test";
import type { LinkDecision } from "./contract";
import { scoreEvent } from "./event-score";

const items: Record<string, string> = { pr1: "w1", pr2: "w1", pr9: "w9" };
const itemsOf = (subject: string) =>
  new Set(items[subject] ? [items[subject]] : []);
const gold = [{ to: "pr1", rel: "implements", workItem: "w1" }];
const pick = (
  target: string,
  level: LinkDecision["level"] = "exact",
  relation: LinkDecision["relation"] = "implements"
): LinkDecision => ({ level, target, relation, confidence: 0.9, evidence: [] });

test("the gold exact edge is right under every measure", () => {
  expect(scoreEvent(gold, [pick("pr1")], itemsOf)).toEqual({
    legacy: true,
    d1: true,
    exactOnly: true,
  });
});

test("an exact pick of a sibling PR earns only legacy work-item credit", () => {
  expect(scoreEvent(gold, [pick("pr2")], itemsOf)).toEqual({
    legacy: true,
    d1: false,
    exactOnly: false,
  });
});

test("a work-level link to the gold item satisfies D1 but not exact-only", () => {
  expect(scoreEvent(gold, [pick("pr2", "work")], itemsOf)).toEqual({
    legacy: true,
    d1: true,
    exactOnly: false,
  });
});

test("an extra work-level link outside the gold item fails every measure", () => {
  const verdict = scoreEvent(gold, [pick("pr1"), pick("pr9", "work")], itemsOf);
  expect(verdict).toEqual({ legacy: false, d1: false, exactOnly: false });
});

test("a no-gold event is right only when nothing live is emitted", () => {
  expect(scoreEvent([], [], itemsOf).d1).toBe(true);
  expect(scoreEvent([], [{ ...pick("pr1"), abstain: true }], itemsOf).d1).toBe(
    true
  );
  expect(scoreEvent([], [pick("pr1")], itemsOf).d1).toBe(false);
});

test("the wrong relation on the gold target fails every measure", () => {
  const verdict = scoreEvent(
    gold,
    [pick("pr1", "exact", "discusses")],
    itemsOf
  );
  expect(verdict).toEqual({ legacy: false, d1: false, exactOnly: false });
});
