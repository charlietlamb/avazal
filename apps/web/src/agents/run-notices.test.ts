import { describe, expect, test } from "bun:test";
import type { RunState } from "@avazal/schema/agents/runs/events";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { RunView } from "@avazal/schema/agents/runs/run";
import { runNotices, statesOf } from "@/agents/run-notices";

const ME = "user_me";

const run = (state: RunState, fields: Partial<RunView> = {}): RunView => ({
  id: AgentRunId.make("arun_1"),
  harness: "devin",
  credentialId: null,
  title: "Fix invite links",
  target: null,
  state,
  externalUrl: null,
  replyId: null,
  source: { _tag: "Direct" },
  bound: true,
  requesterId: ME,
  lastSeq: 4,
  createdAt: new Date(0),
  updatedAt: new Date(1000),
  ...fields,
});

const after = (from: RunState, to: RunView) =>
  runNotices(statesOf([run(from)]), [to], ME);

describe("runNotices", () => {
  test("notifies once when my run needs me, finishes or fails", () => {
    expect(after("working", run("needs_input")).map((n) => n.title)).toEqual([
      "Devin needs you",
    ]);
    expect(after("working", run("review"))[0]?.title).toBe("Devin finished");
    expect(after("needs_input", run("failed"))[0]?.title).toBe("Devin failed");
  });

  test("links to the run and its chat thread", () => {
    const [notice] = after("working", run("done"));
    expect(notice).toMatchObject({
      reason: "agent",
      body: "Fix invite links",
      path: "/agents?run=arun_1",
      place: null,
    });
  });

  test("stays quiet for unchanged outcomes, new runs, cancels and other people's runs", () => {
    expect(after("review", run("done"))).toEqual([]);
    expect(after("working", run("cancelled"))).toEqual([]);
    expect(after("working", run("working"))).toEqual([]);
    expect(
      after("working", run("done", { requesterId: "user_other" }))
    ).toEqual([]);
    expect(runNotices(new Map(), [run("done")], ME)).toEqual([]);
  });
});
