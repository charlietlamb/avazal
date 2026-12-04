import { expect, test } from "bun:test";
import type { Group } from "../../src/links/candidates";
import type { Truth } from "./truth";
import { keepsWorkItemPick, workItemReplayGroup } from "./work-item-rules";

test("only held-out non-multi thread groups are read from the cache", () => {
  const group = {
    source: { kind: "thread", subject: "test" },
    multi: false,
  } satisfies {
    multi: Group["multi"];
    source: Pick<Group["source"], "kind" | "subject">;
  };
  const truth = {
    splitOf: (subject: string) => (subject === "test" ? "test" : "dev"),
  } satisfies Pick<Truth, "splitOf">;
  expect(workItemReplayGroup(group, truth)).toBe(true);
  expect(workItemReplayGroup({ ...group, multi: true }, truth)).toBe(false);
  expect(
    workItemReplayGroup(
      { ...group, source: { ...group.source, subject: "dev" } },
      truth
    )
  ).toBe(false);
  expect(
    workItemReplayGroup(
      { ...group, source: { ...group.source, kind: "deploy" } },
      truth
    )
  ).toBe(false);
});

test("the two-key rule requires embeddings and both present scores", () => {
  const pick = { final: 0.63, feature: 0.2, judge: 0.55, unembedded: false };
  expect(keepsWorkItemPick("score", "thread→ticket", pick)).toBe(true);
  expect(keepsWorkItemPick("twoKey", "thread→ticket", pick)).toBe(true);
  expect(
    keepsWorkItemPick("twoKey", "thread→ticket", { ...pick, unembedded: true })
  ).toBe(false);
  expect(
    keepsWorkItemPick("twoKey", "thread→ticket", { ...pick, judge: undefined })
  ).toBe(false);
  expect(
    keepsWorkItemPick("twoKey", "thread→ticket", { ...pick, feature: 0.19 })
  ).toBe(false);
  expect(
    keepsWorkItemPick("twoKey", "thread→ticket", { ...pick, judge: 0.54 })
  ).toBe(false);
});
