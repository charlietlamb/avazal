import { expect, test } from "bun:test";
import type { EventView } from "@/ledger/api/contract/event";
import { runSummary } from "@/ledger/features/timeline/run-summary";

const event = (type: string, data: Record<string, string> = {}) =>
  ({ type, data }) as unknown as EventView;

test("a run reads as counts in the order they happened", () => {
  expect(
    runSummary([
      event("slack.message.posted"),
      event("linear.issue.moved", { state: "Todo" }),
      event("slack.message.posted"),
      event("github.commit.pushed"),
      event("slack.message.posted"),
      event("linear.issue.moved", { state: "In progress" }),
      event("github.commit.pushed"),
    ])
  ).toBe("3 replies, moved to In progress, 2 commits");
});

test("events without a summary are counted together", () => {
  expect(
    runSummary([
      event("vercel.deployment.succeeded"),
      event("capy.session.started"),
      event("github.commit.pushed"),
    ])
  ).toBe("2 other events, 1 commit");
});
