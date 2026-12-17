import type { HarnessId } from "@avazal/harnesses/schema/harness";
import { RunStepId } from "@avazal/harnesses/schema/harness-event";
import type { RunEvent } from "@avazal/schema/agents/runs/events";
import { foldAll } from "@avazal/schema/agents/runs/fold";
import { AgentConnectionId, AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { RunView } from "@avazal/schema/agents/runs/run";
import { emptyTranscript } from "@avazal/schema/agents/runs/transcript";

export const DEMO_NOW = new Date("2026-01-12T10:47:00Z");
const START = new Date("2026-01-12T10:46:25Z");
const TARGET = { id: "fernhouse/web", label: "fernhouse/web" };

interface RunStory {
  readonly command: string;
  readonly harness: HarnessId;
  readonly output: string;
  readonly prompt: string;
  readonly pullRequest?: number;
  readonly result: string;
  readonly title: string;
}

function runStory(story: RunStory, complete: boolean) {
  const id = AgentRunId.make(`arun_workspace_${story.harness}`);
  const stepId = RunStepId.make("step1");
  const events: RunEvent[] = [
    {
      _tag: "UserMessage",
      messageId: "m1",
      text: story.prompt,
      images: [],
      by: "Charlie",
      via: "avazal",
    },
    { _tag: "StateChanged", state: "working" },
    { _tag: "StepStarted", stepId, kind: "run", title: story.command },
    { _tag: "StepOutput", stepId, chunk: story.output },
  ];
  if (complete) {
    events.push(
      { _tag: "StepFinished", stepId, outcome: "ok", summary: "Passed" },
      { _tag: "TextDone", partId: "t1", text: story.result }
    );
    if (story.pullRequest === undefined) {
      events.push({ _tag: "StateChanged", state: "done" });
    } else {
      events.push(
        {
          _tag: "PullRequest",
          url: `https://github.com/fernhouse/web/pull/${story.pullRequest}`,
          title: story.title,
          number: story.pullRequest,
          state: "open",
        },
        { _tag: "StateChanged", state: "review" }
      );
    }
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
    connectionId: AgentConnectionId.make(`acred_workspace_${story.harness}`),
    createdAt: START,
    externalUrl: null,
    harness: story.harness,
    id,
    lastSeq: events.length,
    replyId: null,
    requesterId: "demo",
    source: { _tag: "Direct" },
    state: transcript.state,
    target: TARGET,
    title: story.title,
    updatedAt: DEMO_NOW,
  };
  return { run, transcript };
}

const DOMAINS: RunStory = {
  harness: "codex",
  title: "Fix custom domain redirects",
  prompt: "Fix the redirect loop on custom domains.",
  command: "bun test redirects",
  output: "✓ preserves the custom hostname",
  result: "The redirect now preserves the custom hostname. All 8 tests pass.",
  pullRequest: 84,
};

const TLS: RunStory = {
  harness: "claude",
  title: "Verify TLS on staging",
  prompt: "Check that TLS works on a new custom domain.",
  command: "bun test domain-tls",
  output: "✓ provisions a valid certificate",
  result:
    "Staging provisions a valid certificate and renews it without downtime.",
};

const states = (complete: boolean) => ({
  domains: runStory(DOMAINS, complete),
  tls: runStory(TLS, complete),
});

const RUNNING = states(false);
const COMPLETE = states(true);

export const demoRuns = (complete: boolean) => (complete ? COMPLETE : RUNNING);
export type DemoRun = typeof RUNNING.domains;
