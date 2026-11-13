import { describe, expect, test } from "bun:test";
import { plainText } from "../../chat/messages/rich-text";
import type { RunEvent } from "./events";
import { foldAll } from "./fold";
import type { AgentRunId } from "./ids";
import { type RunCardInput, runCard } from "./run-card";
import { emptyTranscript } from "./transcript";

const card = (events: readonly RunEvent[], extra?: Partial<RunCardInput>) =>
  plainText(
    runCard({
      by: "Charlie",
      externalUrl: "https://devin.ai/sessions/s1",
      harness: "devin",
      runUrl: "https://app.avazal.com/agents?run=arun_1",
      target: { id: "r1", label: "acme/web" },
      title: "Fix toggle overlap",
      transcript: foldAll(
        emptyTranscript,
        events.map((event, index) => ({
          runId: "arun_1" as AgentRunId,
          seq: index + 1,
          at: new Date(60_000 * index),
          event,
        }))
      ),
      ...extra,
    })
  );

const step = (id: string, title: string): RunEvent[] => [
  { _tag: "StepStarted", stepId: id, kind: "read", title },
  { _tag: "StepFinished", stepId: id, outcome: "ok" },
];

describe("runCard", () => {
  test("a running run shows its state, target and the last three steps", () => {
    const text = card([
      { _tag: "StateChanged", state: "working" },
      ...step("s1", "a.ts"),
      ...step("s2", "b.ts"),
      ...step("s3", "c.ts"),
      { _tag: "StepStarted", stepId: "s4", kind: "edit", title: "d.ts" },
    ]);
    expect(text).toContain("Fix toggle overlap");
    expect(text).toContain("Running · acme/web");
    expect(text).not.toContain("a.ts");
    expect(text).toContain("✓ Read b.ts");
    expect(text).toContain("• Editing d.ts");
    expect(text).toContain("Open in Avazal");
    expect(text).toContain("Open in Devin");
    expect(text).toContain("Started by Charlie from Avazal");
  });

  test("an open question is quoted until it is answered", () => {
    const asked: RunEvent[] = [
      {
        _tag: "Asked",
        questionId: "q1",
        text: "Above or inline?",
        options: [],
      },
      { _tag: "StateChanged", state: "needs_input" },
    ];
    expect(card(asked)).toContain("Above or inline?");
    expect(
      card([
        ...asked,
        { _tag: "Answered", questionId: "q1", answer: "Above", by: "Charlie" },
      ])
    ).not.toContain("Above or inline?");
  });

  test("a finished run shows how long it took and its pull request", () => {
    const text = card([
      { _tag: "StateChanged", state: "working" },
      {
        _tag: "PullRequest",
        url: "https://github.com/acme/web/pull/7",
        title: "Fix toggle",
      },
      { _tag: "StateChanged", state: "done" },
    ]);
    expect(text).toContain("Done · 2m · acme/web");
    expect(text).toContain("Fix toggle");
  });

  test("a settled run sums up its steps and quotes the answer", () => {
    const text = card([
      { _tag: "StateChanged", state: "working" },
      ...step("s1", "a.ts"),
      { _tag: "StepStarted", stepId: "s2", kind: "run", title: "" },
      { _tag: "StepFinished", stepId: "s2", outcome: "ok" },
      { _tag: "TextDone", partId: "t1", text: "Run bun dev.\nMore detail." },
      { _tag: "StateChanged", state: "review" },
    ]);
    expect(text).toContain("Read 1 file, ran 1 command");
    expect(text).not.toContain("✓ Read a.ts");
    expect(text).toContain("Run bun dev.");
    expect(text).not.toContain("More detail.");
  });

  test("a running step keeps one short line and drops an empty title", () => {
    const text = card([
      { _tag: "StateChanged", state: "working" },
      { _tag: "StepStarted", stepId: "s1", kind: "run", title: "" },
      {
        _tag: "StepStarted",
        stepId: "s2",
        kind: "run",
        title: `ls ${"x".repeat(80)}\nsecond line`,
      },
    ]);
    expect(text).toContain("• Running\n");
    expect(text).toContain(`• Running ls ${"x".repeat(56)}…`);
    expect(text).not.toContain("second line");
  });

  test("a private Capy run shows counts but never its content", () => {
    const events: RunEvent[] = [
      { _tag: "StateChanged", state: "working" },
      ...step("s1", "secret.ts"),
      { _tag: "Asked", questionId: "q1", text: "Ship it?", options: [] },
      { _tag: "TextDone", partId: "t1", text: "The secret plan." },
    ];
    const running = card(events, { harness: "capy" });
    expect(running).toContain("Read 1 file");
    expect(running).not.toContain("secret.ts");
    expect(running).not.toContain("Ship it?");
    const settled = card(
      [...events, { _tag: "StateChanged", state: "review" }],
      {
        harness: "capy",
      }
    );
    expect(settled).not.toContain("The secret plan.");
    expect(settled).toContain("Open in Avazal");
  });

  test("without a vendor link only Avazal is linked", () => {
    expect(card([], { externalUrl: null })).not.toContain("Open in Devin");
  });
});
