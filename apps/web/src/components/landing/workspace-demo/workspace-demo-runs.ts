import { RunStepId } from "@avazal/harnesses/schema/harness-event";
import type { RunEvent } from "@avazal/schema/agents/runs/events";
import { foldAll } from "@avazal/schema/agents/runs/fold";
import { AgentConnectionId, AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { RunView } from "@avazal/schema/agents/runs/run";
import { emptyTranscript } from "@avazal/schema/agents/runs/transcript";

export const DEMO_NOW = new Date("2026-01-12T10:47:00Z");
const START = new Date("2026-01-12T10:46:25Z");
const TARGET = { id: "fernhouse/web", label: "fernhouse/web" };

const title = "Fix domain redirects";

function redirectRun(complete: boolean) {
  const id = AgentRunId.make("arun_workspace_codex");
  const stepId = RunStepId.make("step1");
  const events: RunEvent[] = [
    {
      _tag: "UserMessage",
      messageId: "m1",
      text: "Fix the redirect loop on custom domains.",
      images: [],
      by: "Charlie",
      via: "avazal",
    },
    { _tag: "StateChanged", state: "working" },
    { _tag: "StepStarted", stepId, kind: "run", title: "bun test redirects" },
    { _tag: "StepOutput", stepId, chunk: "✓ preserves the custom hostname" },
  ];
  if (complete) {
    events.push(
      { _tag: "StepFinished", stepId, outcome: "ok", summary: "Passed" },
      {
        _tag: "TextDone",
        partId: "t1",
        text: "The redirect now preserves the custom hostname. All 8 tests pass.",
      },
      {
        _tag: "PullRequest",
        url: "https://github.com/fernhouse/web/pull/84",
        title,
        number: 84,
        state: "open",
      },
      { _tag: "StateChanged", state: "done" }
    );
  }
  const transcript = foldAll(
    emptyTranscript,
    events.map((event, index) => ({
      at: new Date(START.getTime() + index * 4000),
      event,
      runId: id,
      seq: index + 1,
    }))
  );
  const run: RunView = {
    access: "key",
    bound: false,
    connectionId: AgentConnectionId.make("acred_workspace_codex"),
    createdAt: START,
    externalUrl: null,
    harness: "codex",
    id,
    lastSeq: events.length,
    replyId: null,
    requesterId: "demo",
    source: { _tag: "Direct" },
    state: transcript.state,
    target: TARGET,
    title,
    updatedAt: DEMO_NOW,
  };
  return { run, transcript };
}

const RUNNING = redirectRun(false);
const COMPLETE = redirectRun(true);

export const demoRun = (complete: boolean) => (complete ? COMPLETE : RUNNING);
export type DemoRun = typeof RUNNING;
