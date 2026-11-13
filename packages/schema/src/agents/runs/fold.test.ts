import { describe, expect, test } from "bun:test";
import { describeSteps, summaryLine } from "./describe";
import type { Envelope, RunEvent } from "./events";
import { fold, foldAll } from "./fold";
import type { AgentRunId } from "./ids";
import { emptyTranscript } from "./transcript";

const runId = "arun_test" as AgentRunId;

const envelopes = (events: readonly RunEvent[]): Envelope[] =>
  events.map((event, index) => ({
    runId,
    seq: index + 1,
    at: new Date(1000 * (index + 1)),
    event,
  }));

const run = (events: readonly RunEvent[]) =>
  foldAll(emptyTranscript, envelopes(events));

const ask: RunEvent = {
  _tag: "UserMessage",
  messageId: "m1",
  text: "Fix the invite links",
  by: "Charlie",
  via: "avazal",
};

describe("fold", () => {
  test("streamed text joins into one part and TextDone replaces it", () => {
    const streaming = run([
      ask,
      { _tag: "TextDelta", partId: "t1", delta: "Found " },
      { _tag: "TextDelta", partId: "t1", delta: "it." },
    ]);
    expect(streaming.parts.at(-1)).toEqual({
      _tag: "Text",
      id: "t1",
      text: "Found it.",
      streaming: true,
    });
    const done = fold(streaming, {
      runId,
      seq: 4,
      at: new Date(4000),
      event: { _tag: "TextDone", partId: "t1", text: "Found it. Fixed." },
    });
    expect(done.parts.at(-1)).toEqual({
      _tag: "Text",
      id: "t1",
      text: "Found it. Fixed.",
      streaming: false,
    });
  });

  test("consecutive steps group, and text after them closes the group", () => {
    const transcript = run([
      ask,
      { _tag: "StepStarted", stepId: "s1", kind: "read", title: "a.ts" },
      { _tag: "StepFinished", stepId: "s1", outcome: "ok" },
      { _tag: "StepStarted", stepId: "s2", kind: "run", title: "bun test" },
      { _tag: "StepOutput", stepId: "s2", chunk: "1 failed" },
      { _tag: "StepFinished", stepId: "s2", outcome: "failed" },
      { _tag: "TextDone", partId: "t1", text: "One test fails." },
    ]);
    expect(transcript.parts.map((part) => part._tag)).toEqual([
      "User",
      "Steps",
      "Text",
    ]);
    const steps = transcript.parts[1];
    expect(steps?._tag === "Steps" && steps.steps.length).toBe(2);
    expect(steps?._tag === "Steps" && steps.endedAt).toEqual(new Date(7000));
    expect(steps?._tag === "Steps" && steps.steps[1]?.output).toBe("1 failed");
    expect(steps?._tag === "Steps" && describeSteps(steps.steps)).toBe(
      "read 1 file, ran 1 command"
    );
  });

  test("a question waits for its answer", () => {
    const asked = run([
      ask,
      {
        _tag: "Asked",
        questionId: "q1",
        text: "Same person?",
        options: [{ label: "No", recommended: true }],
      },
      { _tag: "StateChanged", state: "needs_input" },
    ]);
    expect(asked.state).toBe("needs_input");
    expect(summaryLine(asked)).toBe("Same person?");
    const answered = fold(asked, {
      runId,
      seq: 4,
      at: new Date(4000),
      event: { _tag: "Answered", questionId: "q1", answer: "No", by: "Maya" },
    });
    const question = answered.parts.find((part) => part._tag === "Question");
    expect(question?._tag === "Question" && question.answer).toEqual({
      text: "No",
      by: "Maya",
    });
  });

  test("replayed and duplicate envelopes change nothing", () => {
    const events = envelopes([
      ask,
      { _tag: "TextDelta", partId: "t1", delta: "a" },
    ]);
    const once = foldAll(emptyTranscript, events);
    expect(foldAll(once, events)).toBe(once);
  });

  test("a final state sticks and settles streaming text", () => {
    const transcript = run([
      ask,
      { _tag: "TextDelta", partId: "t1", delta: "half" },
      { _tag: "StateChanged", state: "cancelled" },
      { _tag: "StateChanged", state: "working" },
    ]);
    expect(transcript.state).toBe("cancelled");
    expect(transcript.parts.at(-1)).toMatchObject({ streaming: false });
  });

  test("a pull request updates in place", () => {
    const transcript = run([
      { _tag: "PullRequest", url: "https://x/pr/1", number: 1 },
      { _tag: "PullRequest", url: "https://x/pr/1", state: "merged" },
    ]);
    expect(transcript.parts).toEqual([
      {
        _tag: "PullRequest",
        id: "https://x/pr/1",
        url: "https://x/pr/1",
        title: null,
        number: 1,
        state: "merged",
      },
    ]);
  });

  test("summaryLine falls back to the state label", () => {
    expect(summaryLine(emptyTranscript)).toBe("Queued");
  });
});
