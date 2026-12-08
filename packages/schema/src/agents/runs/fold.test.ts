import { describe, expect, test } from "bun:test";
import {
  RunQuestionId,
  RunStepId,
} from "@avazal/harnesses/schema/harness-event";
import {
  activityLine,
  describeSteps,
  latestPart,
  liveLine,
  STATE_LABEL,
  summaryLine,
  transcriptSteps,
  undoableSteps,
  undoState,
  waitingLine,
} from "./describe";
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
      {
        _tag: "StepStarted",
        stepId: RunStepId.make("s1"),
        kind: "read",
        title: "a.ts",
      },
      { _tag: "StepFinished", stepId: RunStepId.make("s1"), outcome: "ok" },
      {
        _tag: "StepStarted",
        stepId: RunStepId.make("s2"),
        kind: "run",
        title: "bun test",
      },
      { _tag: "StepOutput", stepId: RunStepId.make("s2"), chunk: "1 failed" },
      { _tag: "StepFinished", stepId: RunStepId.make("s2"), outcome: "failed" },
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
        questionId: RunQuestionId.make("q1"),
        text: "Same person?",
        options: [{ label: "No", recommended: true }],
      },
      { _tag: "StateChanged", state: "needs_input" },
    ]);
    expect(asked.state).toBe("needs_input");
    expect(summaryLine(asked)).toBe("Same person?");
    expect(liveLine(asked)).toBe("Same person?");
    const answered = fold(asked, {
      runId,
      seq: 4,
      at: new Date(4000),
      event: {
        _tag: "Answered",
        questionId: RunQuestionId.make("q1"),
        answer: "No",
        by: "Maya",
      },
    });
    const question = answered.parts.find((part) => part._tag === "Question");
    expect(liveLine(answered)).toBe("Needs you");
    expect(question?._tag === "Question" && question.answer).toEqual({
      text: "No",
      by: "Maya",
      decision: null,
    });
  });

  test("the agent's copy of a message sent from here is not shown twice", () => {
    const echo = (text: string): RunEvent => ({
      _tag: "UserMessage",
      messageId: text,
      text,
      by: "Charlie",
      via: "vendor",
    });
    const users = run([ask, echo("Fix the invite links "), echo("Ship it")])
      .parts.filter((part) => part._tag === "User")
      .map((part) => part.text);
    expect(users).toEqual(["Fix the invite links", "Ship it"]);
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

  test("a finished run settles its open steps and ignores late work", () => {
    const transcript = run([
      ask,
      {
        _tag: "StepStarted",
        stepId: RunStepId.make("s1"),
        kind: "run",
        title: "bun test",
      },
      { _tag: "StateChanged", state: "failed" },
      {
        _tag: "StepStarted",
        stepId: RunStepId.make("s2"),
        kind: "run",
        title: "late",
      },
      { _tag: "StepOutput", stepId: RunStepId.make("s1"), chunk: "late" },
      {
        _tag: "Asked",
        questionId: RunQuestionId.make("q1"),
        text: "Still there?",
        options: [],
      },
      { _tag: "TextDelta", partId: "t1", delta: "Late note" },
    ]);
    expect(transcript.parts.map((part) => part._tag)).toEqual([
      "User",
      "Steps",
      "Text",
    ]);
    const steps = transcript.parts[1];
    expect(steps?._tag === "Steps" && steps.steps).toMatchObject([
      { id: "s1", outcome: "failed", output: "" },
    ]);
    expect(transcript.parts[2]).toMatchObject({ streaming: false });
  });

  test("a done run's open question no longer leads its summary", () => {
    const transcript = run([
      ask,
      {
        _tag: "Asked",
        questionId: RunQuestionId.make("q1"),
        text: "Ship it?",
        options: [],
      },
      { _tag: "StateChanged", state: "done" },
    ]);
    expect(summaryLine(transcript)).toBe("Archived");
  });

  test("a step started twice stays one step", () => {
    const transcript = run([
      {
        _tag: "StepStarted",
        stepId: RunStepId.make("s1"),
        kind: "run",
        title: "a",
      },
      {
        _tag: "StepStarted",
        stepId: RunStepId.make("s1"),
        kind: "run",
        title: "a",
      },
    ]);
    const steps = transcript.parts[0];
    expect(steps?._tag === "Steps" && steps.steps.length).toBe(1);
  });

  test("trimmed output never starts with half an emoji", () => {
    const transcript = run([
      {
        _tag: "StepStarted",
        stepId: RunStepId.make("s1"),
        kind: "run",
        title: "a",
      },
      {
        _tag: "StepOutput",
        stepId: RunStepId.make("s1"),
        chunk: `${"😀".repeat(4001)}x`,
      },
    ]);
    const steps = transcript.parts[0];
    const output =
      steps?._tag === "Steps" ? (steps.steps[0]?.output ?? "") : "";
    expect(output.isWellFormed()).toBe(true);
  });

  test("usage keeps the last known model and cost, even after the run ends", () => {
    const transcript = run([
      ask,
      { _tag: "Usage", model: "claude-opus-5-5", costUsd: 0.01 },
      { _tag: "StateChanged", state: "done" },
      { _tag: "Usage", model: null, costUsd: 0.03 },
    ]);
    expect(transcript.usage).toEqual({
      model: "claude-opus-5-5",
      costUsd: 0.03,
    });
    expect(transcript.parts.map((part) => part._tag)).toEqual(["User"]);
  });

  test("summaryLine falls back to the state label", () => {
    expect(summaryLine(emptyTranscript)).toBe("Starting");
  });

  test.each([
    ["```python\nprint(1)\n```\n\nPrinted one.", "Printed one."],
    ["\n```python\nprint(1)\n```", "Shared Python code"],
    ["```\nprint(1)\n```", "Shared code"],
    [
      "Here's the **TypeScript** version. It uses `bigint` per [the docs](https://x.dev).",
      "Here's the TypeScript version. It uses bigint per the docs.",
    ],
    [
      "- Kept _snake_case_ names in *one* file",
      "Kept snake_case names in one file",
    ],
  ])("summaryLine prefers clean prose outside code in %j", (text, line) => {
    const transcript = run([
      ask,
      { _tag: "TextDone", partId: "t1", text },
      { _tag: "StateChanged", state: "done" },
    ]);
    expect(summaryLine(transcript)).toBe(line);
  });

  test("a failed run keeps its reason and sums up with it", () => {
    const transcript = run([
      ask,
      { _tag: "TextDone", partId: "t1", text: "Trying the build" },
      { _tag: "StateChanged", state: "failed", detail: "Build failed" },
      { _tag: "StateChanged", state: "cancelled", detail: "Too late" },
    ]);
    expect(transcript.reason).toBe("Build failed");
    expect(summaryLine(transcript)).toBe("Build failed");
  });
});

describe("activity", () => {
  const working: RunEvent = { _tag: "StateChanged", state: "working" };

  test.each([
    ["a queued run is starting", [], "Starting…"],
    ["a working run between steps is thinking", [ask, working], "Thinking…"],
    [
      "a running step speaks for itself",
      [
        ask,
        working,
        {
          _tag: "StepStarted",
          stepId: RunStepId.make("s1"),
          kind: "read",
          title: "a.ts",
        },
      ],
      undefined,
    ],
    [
      "streamed text shows as it is written",
      [ask, working, { _tag: "TextDelta", partId: "t1", delta: "Found it" }],
      "Found it",
    ],
    [
      "the live line follows the newest words, not the first line",
      [
        ask,
        working,
        {
          _tag: "TextDelta",
          partId: "t1",
          delta: `First line\n\nNow ${"x".repeat(70)} done`,
        },
      ],
      `…${"x".repeat(54)} done`,
    ],
    [
      "a run waiting for review is quiet",
      [ask, { _tag: "StateChanged", state: "review" }],
      undefined,
    ],
  ] as const)("%s", (_, events, expected) => {
    expect(activityLine(run(events))).toBe(expected);
  });

  test("a reply to an open question goes back to thinking", () => {
    const replied = run([
      ask,
      {
        _tag: "Asked",
        questionId: RunQuestionId.make("q1"),
        text: "Which branch?",
        options: [],
      },
      { _tag: "StateChanged", state: "needs_input" },
      { ...ask, messageId: "m2", text: "main" },
      working,
    ]);
    expect(liveLine(replied)).toBe("Thinking…");
  });

  test("the waiting line leaves streamed text to the transcript", () => {
    const writing = run([
      ask,
      working,
      { _tag: "TextDelta", partId: "t1", delta: "Found it" },
    ]);
    expect(waitingLine(writing)).toBeUndefined();
    expect(liveLine(writing)).toBe("Found it");
  });
});

const task = { tool: "tasks_create", ref: "task_1" } as const;

const avazalStep = (id: string, undo = task): readonly RunEvent[] => {
  const stepId = RunStepId.make(id);
  return [
    { _tag: "StepStarted", stepId, kind: "tool", title: "tasks_create" },
    { _tag: "StepFinished", stepId, outcome: "ok", risk: "inApp", undo },
  ];
};

const report = (summary: string): RunEvent => ({
  _tag: "Reported",
  summary,
  status: "done",
  outcomes: [{ label: "Spec", url: "https://example.com/spec" }],
  source: "agent",
});

const done: RunEvent = { _tag: "StateChanged", state: "done" };

const stepsOf = (events: readonly RunEvent[]) =>
  transcriptSteps(run(events)).map((step) => ({
    id: step.id,
    undo: undoState(step),
    undoneBy: step.undoneBy,
  }));

describe("run contract", () => {
  test("message, tool, ask and report fold into their four parts", () => {
    const transcript = run([
      ask,
      { _tag: "TextDone", partId: "t1", text: "Filing a task." },
      ...avazalStep("avazal:c1"),
      {
        _tag: "Asked",
        questionId: RunQuestionId.make("aask_1"),
        text: "Post the fix to #eng?",
        options: [],
        detail: "Draft below",
        link: "https://example.com/draft",
        action: {
          tool: "messages_send",
          input: { conversationId: "chcv_1", text: "Fixed" },
        },
      },
      {
        _tag: "Answered",
        questionId: RunQuestionId.make("aask_1"),
        answer: "Approved",
        by: "Maya",
        decision: "approved",
      },
      report("Filed a task and posted the fix"),
    ]);
    expect(transcript.parts.map((part) => part._tag)).toEqual([
      "User",
      "Text",
      "Steps",
      "Question",
      "Report",
    ]);
    const [step] = transcriptSteps(transcript);
    expect(step).toMatchObject({ risk: "inApp", undo: task, undoneBy: null });
    expect(latestPart(transcript, "Question")).toMatchObject({
      detail: "Draft below",
      link: "https://example.com/draft",
      action: { tool: "messages_send" },
      answer: { text: "Approved", by: "Maya", decision: "approved" },
    });
    expect(latestPart(transcript, "Report")).toMatchObject({
      summary: "Filed a task and posted the fix",
      status: "done",
      source: "agent",
    });
  });

  test("a second report replaces the first and pull requests join its outcomes", () => {
    const pullRequest = (url: string): RunEvent => ({
      _tag: "PullRequest",
      url,
      title: "Fix invites",
    });
    const transcript = run([
      ask,
      pullRequest("https://github.com/a/b/pull/1"),
      report("First"),
      report("Second"),
      pullRequest("https://github.com/a/b/pull/2"),
      pullRequest("https://github.com/a/b/pull/2"),
    ]);
    const reports = transcript.parts.filter((part) => part._tag === "Report");
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({
      summary: "Second",
      outcomes: [
        { label: "Spec", url: "https://example.com/spec" },
        { label: "Fix invites", url: "https://github.com/a/b/pull/1" },
        { label: "Fix invites", url: "https://github.com/a/b/pull/2" },
      ],
    });
  });

  test("a step's undo marks it undone and leaves the run state alone", () => {
    const events = [
      ask,
      ...avazalStep("avazal:c1"),
      ...avazalStep("avazal:c2"),
      {
        _tag: "StepStarted",
        stepId: RunStepId.make("vendor"),
        kind: "run",
        title: "git push",
      },
      { _tag: "StepFinished", stepId: RunStepId.make("vendor"), outcome: "ok" },
      done,
      { _tag: "Undone", stepId: RunStepId.make("avazal:c1"), by: "Maya" },
      { _tag: "Undone", stepId: RunStepId.make("vendor"), by: "Maya" },
    ] satisfies readonly RunEvent[];
    expect(run(events).state).toBe("done");
    expect(stepsOf(events)).toEqual([
      { id: "avazal:c1", undo: "undone", undoneBy: "Maya" },
      { id: "avazal:c2", undo: "available", undoneBy: null },
      { id: "vendor", undo: "none", undoneBy: null },
    ]);
    expect(undoableSteps(run(events)).map((step) => step.id)).toEqual([
      "avazal:c2",
    ]);
  });

  test("a run's undo undoes every step newest first and ends undone", () => {
    const finished = [
      ask,
      ...avazalStep("avazal:c1"),
      ...avazalStep("avazal:c2"),
      done,
    ] satisfies readonly RunEvent[];
    expect(undoableSteps(run(finished)).map((step) => step.id)).toEqual([
      "avazal:c2",
      "avazal:c1",
    ]);
    const undone = run([
      ...finished,
      { _tag: "Undone", stepId: RunStepId.make("avazal:c2"), by: "Maya" },
      { _tag: "Undone", stepId: RunStepId.make("avazal:c1"), by: "Maya" },
      { _tag: "StateChanged", state: "undone" },
      { _tag: "StateChanged", state: "working" },
    ]);
    expect(undone.state).toBe("undone");
    expect(STATE_LABEL[undone.state]).toBe("Undone");
    expect(undoableSteps(undone)).toEqual([]);
  });

  test("only a done run can become undone", () => {
    expect(run([ask, { _tag: "StateChanged", state: "undone" }]).state).toBe(
      "undone"
    );
    expect(
      run([
        ask,
        { _tag: "StateChanged", state: "failed" },
        { _tag: "StateChanged", state: "undone" },
      ]).state
    ).toBe("failed");
  });
});
