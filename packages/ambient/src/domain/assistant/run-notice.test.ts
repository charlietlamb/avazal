import { describe, expect, test } from "bun:test";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import {
  emptyTranscript,
  type Transcript,
  type TranscriptPart,
} from "@avazal/schema/agents/runs/transcript";
import type { RunNoticeOutcome } from "@avazal/schema/ambient/effects";
import { runNoticePath, runNoticeText } from "./run-notice";

const run = { harness: "devin", title: "Fix invite links" } as const;

const transcript = (
  parts: readonly TranscriptPart[],
  reason: string | null = null
): Transcript => ({ ...emptyTranscript, parts, reason });

const bodyOf = (outcome: RunNoticeOutcome, detail: Transcript | null) =>
  runNoticeText(run, outcome, detail).body;

const text = (value: string): TranscriptPart => ({
  _tag: "Text",
  id: value,
  streaming: false,
  text: value,
});

describe("runNoticeText", () => {
  test("names the agent, the outcome and the task, and links to the run", () => {
    expect(runNoticeText(run, "finished", null)).toEqual({
      title: "Devin finished · Fix invite links",
      body: "Ready for you to review",
    });
    expect(runNoticeText(run, "asks", null).title).toBe(
      "Devin needs you · Fix invite links"
    );
    expect(runNoticeText(run, "failed", null).title).toBe(
      "Devin failed · Fix invite links"
    );
    expect(runNoticePath(AgentRunId.make("arun_1"))).toBe("/agents?run=arun_1");
  });

  test("without a transcript each outcome gets its fallback line", () => {
    expect(bodyOf("asks", null)).toBe("Waiting for your answer");
    expect(bodyOf("finished", null)).toBe("Ready for you to review");
    expect(bodyOf("failed", null)).toBe("Stopped before it could finish");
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
    expect(bodyOf("finished", transcript([text("x"), pr, report]))).toBe(
      "Invite links now survive a refresh"
    );
    expect(bodyOf("finished", transcript([text("x"), pr]))).toBe(
      "Opened PR #12: Fix invite links"
    );
    expect(
      bodyOf("finished", transcript([text("## All done\n\nmore detail")]))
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
    expect(bodyOf("asks", transcript([question]))).toBe(
      "Should I also update the emails?"
    );
    expect(bodyOf("failed", transcript([], "Tests failed on main"))).toBe(
      "Tests failed on main"
    );
  });
});
