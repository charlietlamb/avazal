import { describe, expect, test } from "bun:test";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { RunView } from "@avazal/schema/agents/runs/run";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import {
  authorOf,
  historyCounts,
  historyFor,
  historyRows,
  triggerRuns,
} from "@/triggers/trigger-history";

const NOW = new Date(Date.UTC(2026, 10, 22));
const DAY = 86_400_000;

const run = (
  id: string,
  triggerId: string | undefined,
  daysAgo: number
): RunView => ({
  id: AgentRunId.make(`arun_${id}`),
  harness: "devin",
  connectionId: null,
  access: "key",
  deviceId: null,
  title: `Message ${id}`,
  target: null,
  state: "done",
  externalUrl: null,
  replyId: null,
  source: {
    _tag: "ChatThread",
    conversationId: ConversationId.make("chcv_support"),
    threadRootId: ExternalId.make(id),
    messageId: ExternalId.make(id),
    author: { _tag: "Member", memberId: ExternalId.make("U0DANA") },
    label: "support",
  },
  bound: false,
  requesterId: "u_me",
  ...(triggerId === undefined ? {} : { triggerId: triggerId as TriggerId }),
  lastSeq: 0,
  createdAt: new Date(NOW.getTime() - daysAgo * DAY),
  updatedAt: NOW,
});

const RUNS = triggerRuns([
  run("old", "trg_a", 10),
  run("direct", undefined, 0),
  run("b", "trg_b", 1),
  run("a", "trg_a", 2),
]);

const byTrigger = (target: RunView, fieldId: string) =>
  fieldId === "trigger" && target.triggerId !== undefined
    ? [{ id: target.triggerId, label: target.triggerId }]
    : [];

describe("trigger history", () => {
  test("keeps only trigger runs, newest first", () => {
    expect(RUNS.map(({ title }) => title)).toEqual([
      "Message b",
      "Message a",
      "Message old",
    ]);
  });

  test("this week hides older runs and counts each tab", () => {
    expect(
      historyRows(RUNS, historyFor(undefined), NOW, byTrigger).map(
        ({ title }) => title
      )
    ).toEqual(["Message b", "Message a"]);
    expect([...historyCounts(RUNS, NOW)]).toEqual([
      ["week", 2],
      ["all", 3],
    ]);
  });

  test("a trigger's header link shows all of its runs and no others", () => {
    expect(
      historyRows(RUNS, historyFor("trg_a"), NOW, byTrigger).map(
        ({ title }) => title
      )
    ).toEqual(["Message a", "Message old"]);
  });

  test("names the message author from the directory", () => {
    const [first] = RUNS;
    if (first === undefined) {
      throw new Error("no runs");
    }
    expect(authorOf(first, [])).toBeNull();
    expect(
      authorOf(first, [
        {
          externalId: ExternalId.make("U0DANA"),
          displayName: "Dana",
          name: "dana.k",
          avatarUrl: null,
        } as never,
      ])
    ).toEqual({ id: "U0DANA", image: null, name: "Dana" });
  });
});
