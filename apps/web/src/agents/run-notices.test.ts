import { describe, expect, test } from "bun:test";
import type { RunState } from "@avazal/schema/agents/runs/events";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { RunView } from "@avazal/schema/agents/runs/run";
import {
  emptyTranscript,
  type Transcript,
  type TranscriptPart,
} from "@avazal/schema/agents/runs/transcript";
import { runChanges, runNotice, statesOf } from "@/agents/run-notices";

const ME = "user_me";

const run = (state: RunState, fields: Partial<RunView> = {}): RunView => ({
  id: AgentRunId.make("arun_1"),
  harness: "devin",
  connectionId: null,
  access: "key",
  deviceId: null,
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
  runChanges(statesOf([run(from)]), [to], ME);

const transcript = (
  parts: readonly TranscriptPart[],
  reason: string | null = null
): Transcript => ({ ...emptyTranscript, parts, reason });

const noticeAfter = (
  from: RunState,
  to: RunState,
  detail: Transcript | null = null
) => {
  const [change] = after(from, run(to));
  if (change === undefined) {
    throw new Error("expected a change");
  }
  return runNotice(change, detail);
};

const text = (value: string): TranscriptPart => ({
  _tag: "Text",
  id: value,
  streaming: false,
  text: value,
});

describe("runChanges", () => {
  test("fires once when my run needs me, finishes or fails", () => {
    expect(after("working", run("needs_input"))[0]?.outcome).toBe("asks");
    expect(after("working", run("review"))[0]?.outcome).toBe("finished");
    expect(after("needs_input", run("failed"))[0]?.outcome).toBe("failed");
  });

  test("stays quiet for unchanged outcomes, new runs, cancels and other people's runs", () => {
    expect(after("review", run("done"))).toEqual([]);
    expect(after("working", run("cancelled"))).toEqual([]);
    expect(after("working", run("working"))).toEqual([]);
    expect(
      after("working", run("done", { requesterId: "user_other" }))
    ).toEqual([]);
    expect(runChanges(new Map(), [run("done")], ME)).toEqual([]);
  });
});

describe("runNotice", () => {
  test("names the agent, the outcome and the task, and links to the run", () => {
    expect(noticeAfter("working", "done")).toMatchObject({
      reason: "agent",
      title: "Devin finished · Fix invite links",
      body: "Ready for you to review",
      path: "/agents?run=arun_1",
      place: null,
    });
    expect(noticeAfter("working", "needs_input").body).toBe(
      "Waiting for your answer"
    );
  });

  test("a finished run leads with its report, then its pull request, then its last words", () => {
    const pr: TranscriptPart = {
      _tag: "PullRequest",
      id: "pr",
      url: "https://github.com/a/b/pull/12",
      number: 12,
      state: "open",
      title: "Fix invite links",
    };
    const report: TranscriptPart = {
      _tag: "Report",
      id: "report",
      outcomes: [],
      source: "agent",
      status: "done",
      summary: "Invite links now survive a refresh",
    };
    expect(
      noticeAfter("working", "review", transcript([text("x"), pr, report])).body
    ).toBe("Invite links now survive a refresh");
    expect(
      noticeAfter("working", "review", transcript([text("x"), pr])).body
    ).toBe("Opened PR #12: Fix invite links");
    expect(
      noticeAfter(
        "working",
        "review",
        transcript([text("## All done\n\nmore detail")])
      ).body
    ).toBe("All done");
  });

  test("a question or failure says what it is", () => {
    const question: TranscriptPart = {
      _tag: "Question",
      id: "q",
      action: null,
      answer: null,
      detail: null,
      link: null,
      options: [],
      text: "Should I also update the emails?",
    };
    expect(
      noticeAfter("working", "needs_input", transcript([question])).body
    ).toBe("Should I also update the emails?");
    expect(
      noticeAfter("working", "failed", transcript([], "Tests failed on main"))
        .body
    ).toBe("Tests failed on main");
  });
});
