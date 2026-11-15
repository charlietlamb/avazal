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
      harness: "devin",
      runUrl: "https://app.avazal.com/agents?run=arun_1",
      target: { id: "r1", label: "acme/web" },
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

const finished: RunEvent[] = [
  { _tag: "StateChanged", state: "working" },
  { _tag: "StepStarted", stepId: "s1", kind: "read", title: "secret.ts" },
  { _tag: "Asked", questionId: "q1", text: "Ship it?", options: [] },
  { _tag: "TextDone", partId: "t1", text: "The plan." },
  {
    _tag: "PullRequest",
    url: "https://github.com/acme/web/pull/7",
    title: "Fix toggle",
    number: 7,
  },
  { _tag: "StateChanged", state: "done" },
];

describe("runCard", () => {
  test("a running run is one line with its state, target and a link", () => {
    expect(
      card([
        { _tag: "StateChanged", state: "working" },
        { _tag: "StepStarted", stepId: "s1", kind: "edit", title: "d.ts" },
      ])
    ).toBe("Devin · Running · acme/web · Open in Avazal");
  });

  test("a finished run adds how long it took and its pull request", () => {
    expect(card(finished)).toBe(
      "Devin · Done · 5m · acme/web · Open in Avazal · PR #7"
    );
  });

  test("a private Capy run never links its pull request", () => {
    expect(card(finished, { harness: "capy", target: null })).toBe(
      "Capy · Done · 5m · Open in Avazal"
    );
  });
});
