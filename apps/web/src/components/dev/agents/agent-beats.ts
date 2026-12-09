import {
  RunQuestionId,
  RunStepId,
} from "@avazal/harnesses/schema/harness-event";
import type { RunImage } from "@avazal/harnesses/schema/image";
import type { Envelope, RunEvent } from "@avazal/schema/agents/runs/events";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { SCREENSHOT } from "@/components/dev/agents/agent-images";

export type Beat = readonly [seconds: number, event: RunEvent];

export const envelopes = (
  runId: AgentRunId,
  startedAt: Date,
  beats: readonly Beat[],
  firstSeq = 1
): readonly Envelope[] =>
  beats.map(([seconds, event], index) => ({
    runId,
    seq: firstSeq + index,
    at: new Date(startedAt.getTime() + seconds * 1000),
    event,
  }));

const prompt = (
  text: string,
  images: readonly RunImage[] = [],
  by = "Charlie"
): Beat => [
  0,
  { _tag: "UserMessage", messageId: "m1", text, images, by, via: "avazal" },
];

const step = (
  at: number,
  stepId: string,
  kind: "read" | "run" | "edit" | "search",
  title: string,
  summary: string
): readonly Beat[] => [
  [at, { _tag: "StepStarted", stepId: RunStepId.make(stepId), kind, title }],
  [
    at + 2,
    {
      _tag: "StepFinished",
      stepId: RunStepId.make(stepId),
      outcome: "ok",
      summary,
    },
  ],
];

export const INVITE_BEATS: readonly Beat[] = [
  [
    0,
    {
      _tag: "UserMessage",
      messageId: "m1",
      text: "Invites to Maya@Acme.com bounce even though she is already a member. Can you fix the matching?",
      by: "Maya",
      via: "slack",
    },
  ],
  [2, { _tag: "StateChanged", state: "working" }],
  [
    40,
    {
      _tag: "TextDone",
      partId: "t1",
      text: "I traced the bounce to `inviteMember`, which compares the stored email with the typed one exactly.",
    },
  ],
  [
    44,
    {
      _tag: "Asked",
      questionId: RunQuestionId.make("q1"),
      text: "Should invite emails match case-insensitively?",
      options: [
        { label: "No, match the exact address", recommended: false },
        { label: "Yes, lowercase both sides", recommended: true },
        { label: "Only the domain part", recommended: false },
      ],
    },
  ],
  [45, { _tag: "StateChanged", state: "needs_input" }],
];

export const STREAM_BEATS: readonly Beat[] = [
  prompt("Make invite matching case-insensitive and add a test.", [SCREENSHOT]),
  [1, { _tag: "StateChanged", state: "working" }],
  ...step(5, "s1", "read", "apps/server/src/invites.ts", "212 lines"),
  ...step(10, "s2", "read", "apps/server/src/members.ts", "88 lines"),
  ...step(15, "s3", "search", "inviteMember", "4 matches"),
  [
    20,
    {
      _tag: "UserMessage",
      messageId: "m2",
      text: "Also check the resend path",
      by: "Maya",
      via: "slack",
      delivery: "queue",
    },
  ],
  [
    22,
    {
      _tag: "StepStarted",
      stepId: RunStepId.make("s4"),
      kind: "run",
      title: "bun test invite",
    },
  ],
  [
    23,
    {
      _tag: "StepOutput",
      stepId: RunStepId.make("s4"),
      chunk: "bun test v1.3\n",
    },
  ],
];

export const STREAM_LIVE_BEATS: readonly Beat[] = [
  [
    1,
    {
      _tag: "StepOutput",
      stepId: RunStepId.make("s4"),
      chunk: "invite.test.ts:\n",
    },
  ],
  [
    2,
    {
      _tag: "StepOutput",
      stepId: RunStepId.make("s4"),
      chunk: "(pass) matches exact\n",
    },
  ],
  [
    3,
    {
      _tag: "StepOutput",
      stepId: RunStepId.make("s4"),
      chunk: "(pass) lowercases\n",
    },
  ],
  [
    4,
    {
      _tag: "StepFinished",
      stepId: RunStepId.make("s4"),
      outcome: "ok",
      summary: "2 passed",
    },
  ],
  [5, { _tag: "TextDelta", partId: "t2", delta: "Both tests pass. " }],
  [6, { _tag: "TextDelta", partId: "t2", delta: "I lowercased the email " }],
  [7, { _tag: "TextDelta", partId: "t2", delta: "in `inviteMember` and the " }],
  [8, { _tag: "TextDelta", partId: "t2", delta: "resend path, " }],
];

export const REVIEW_BEATS: readonly Beat[] = [
  prompt("Rename the billing webhook handler and update its callers."),
  [1, { _tag: "StateChanged", state: "working" }],
  ...step(8, "s1", "edit", "apps/server/src/billing/webhook.ts", "+14 −9"),
  [
    20,
    {
      _tag: "StepStarted",
      stepId: RunStepId.make("s2"),
      kind: "run",
      title: "shell",
      detail: "bun test apps/server/src/billing && bun run typecheck",
    },
  ],
  [
    21,
    {
      _tag: "StepOutput",
      stepId: RunStepId.make("s2"),
      chunk:
        "webhook.test.ts:\n(pass) renames the handler\n(pass) callers resolve\n",
    },
  ],
  [
    40,
    {
      _tag: "StepFinished",
      stepId: RunStepId.make("s2"),
      outcome: "ok",
      summary: "2 passed",
    },
  ],
  ...step(45, "s3", "run", "bash, read_file", "4.2s"),
  [
    90,
    {
      _tag: "TextDone",
      partId: "t1",
      text: "Renamed the handler and updated its 3 callers. Tests pass.",
    },
  ],
  [
    95,
    {
      _tag: "PullRequest",
      url: "https://github.com/acme/web/pull/412",
      title: "Rename billing webhook handler",
      number: 412,
      state: "open",
    },
  ],
  [96, { _tag: "StateChanged", state: "review" }],
];

export const DONE_BEATS: readonly Beat[] = [
  prompt("write a poem using python"),
  [1, { _tag: "StateChanged", state: "working" }],
  ...step(1, "s1", "run", "python3 ~/.capy/work/poem.py", "exit 0"),
  [
    7,
    {
      _tag: "TextDone",
      partId: "t1",
      text: "I wrote a short Python script that builds each line by picking a random subject, verb and place, then ends on a fixed last line. I used a fixed seed, so it prints the same poem every time. Here's what it printed:\n\n> The invoice drifts beneath the cron,\n> A webhook waits in Stripe's grey hall,\n> The invoice drifts where meters fall,\n> and Autumn tracks it all.\n\nThe script is at `~/.capy/work/poem.py`. Remove the `random.seed(42)` line to get a different poem on each run.\n\n- Four lines, one seed\n- No dependencies",
    },
  ],
  [
    20,
    {
      _tag: "UserMessage",
      messageId: "m2",
      text: "show me the code",
      by: "Charlie",
      via: "avazal",
    },
  ],
  [
    24,
    {
      _tag: "TextDone",
      partId: "t2",
      text: '```python\nimport random\nrandom.seed(42)\nsubjects = ["the invoice", "a webhook", "the ledger", "my balance"]\nverbs = ["drifts", "waits", "hums", "resets"]\nplaces = ["past midnight", "in Stripe\'s grey hall", "beneath the cron", "where meters fall"]\nlines = [f"{random.choice(subjects).capitalize()} {random.choice(verbs)} {random.choice(places)}," for _ in range(3)]\nlines.append("and Autumn tracks it all.")\nprint("\\n".join(lines))\n```',
    },
  ],
  [25, { _tag: "Usage", model: "claude-opus-5-5", costUsd: 0.012 }],
  [25, { _tag: "StateChanged", state: "done" }],
];

export const FAILED_BEATS: readonly Beat[] = [
  prompt(
    "Publish desktop release 0.42 to S3 and CloudFront, invalidate the download cache, then post the changelog to #releases."
  ),
  [1, { _tag: "StateChanged", state: "working" }],
  [
    4,
    {
      _tag: "TextDone",
      partId: "t1",
      text: "Building the signed macOS artifacts first, then uploading.",
    },
  ],
  ...step(5, "s1", "run", "bun run desktop:build", "exit 0"),
  [
    260,
    {
      _tag: "StepStarted",
      stepId: RunStepId.make("s2"),
      kind: "run",
      title: "aws s3 sync dist/ s3://avazal-downloads",
    },
  ],
  [
    262,
    {
      _tag: "StepFinished",
      stepId: RunStepId.make("s2"),
      outcome: "failed",
      summary: "exit 1",
    },
  ],
  [263, { _tag: "Usage", model: "gpt-5.3-codex", costUsd: 0.41 }],
  [
    264,
    {
      _tag: "StateChanged",
      state: "failed",
      detail:
        "AWS credentials expired during upload. Nothing was published; the build artifacts were discarded.",
    },
  ],
];
