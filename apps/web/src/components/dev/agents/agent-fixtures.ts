import type { CredentialView } from "@avazal/schema/agents/runs/credentials-api";
import type { Envelope } from "@avazal/schema/agents/runs/events";
import { foldAll } from "@avazal/schema/agents/runs/fold";
import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import { AgentCredentialId, AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { RunSource, RunView } from "@avazal/schema/agents/runs/run";
import { emptyTranscript } from "@avazal/schema/agents/runs/transcript";
import { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import {
  type Beat,
  DONE_BEATS,
  envelopes,
  FAILED_BEATS,
  INVITE_BEATS,
  REVIEW_BEATS,
  STREAM_BEATS,
  STREAM_LIVE_BEATS,
} from "@/components/dev/agents/agent-beats";

const MINUTE = 60_000;
const NOW = Date.now();

const credential = (
  harness: HarnessId,
  fields: Partial<CredentialView>
): CredentialView => ({
  id: AgentCredentialId.make(`acred_${harness}`),
  harness,
  label: "Charlie",
  principal: "charlie@avazal.com",
  hint: "••••4f2a",
  shared: false,
  mine: true,
  status: "ok",
  targets: [],
  createdAt: new Date(NOW - 30 * 24 * 60 * MINUTE),
  ...fields,
});

export const FIXTURE_CREDENTIALS: readonly CredentialView[] = [
  credential("devin", {
    targets: [
      { id: "acme/web", label: "acme/web" },
      { id: "acme/api", label: "acme/api" },
    ],
  }),
  credential("capy", {
    hint: "••••b7e1",
    targets: [{ id: "avazal", label: "Avazal" }],
  }),
  credential("claude", {
    hint: "••••9d1c",
    status: "broken",
    targets: [{ id: "default", label: "Default" }],
  }),
];

const ENGINEERING: RunSource = {
  _tag: "ChatThread",
  conversationId: ConversationId.make("chcv_eng"),
  threadRootId: ExternalId.make("1700000000.000100"),
  label: "# eng · Maya's thread",
};

interface FixtureRun {
  readonly events: readonly Envelope[];
  readonly view: RunView;
}

export const fixtureRun = (
  slug: string,
  harness: HarnessId,
  title: string,
  target: string | null,
  startedMinutesAgo: number,
  beats: readonly Beat[],
  source: RunSource = { _tag: "Direct" }
): FixtureRun => {
  const id = AgentRunId.make(`arun_${slug}`);
  const events = envelopes(
    id,
    new Date(NOW - startedMinutesAgo * MINUTE),
    beats
  );
  const bound = source._tag === "ChatThread";
  return {
    events,
    view: {
      id,
      harness,
      credentialId: AgentCredentialId.make(`acred_${harness}`),
      title,
      target: target === null ? null : { id: target, label: target },
      state: foldAll(emptyTranscript, events).state,
      externalUrl: `https://agent.test/${slug}`,
      replyId: null,
      source,
      bound,
      requesterId: "usr_charlie",
      lastSeq: events.length,
      createdAt: events[0]?.at ?? new Date(NOW),
      updatedAt: events.at(-1)?.at ?? new Date(NOW),
    },
  };
};

export const STREAM_RUN = fixtureRun(
  "stream",
  "capy",
  "Case-insensitive invite matching",
  "Avazal",
  3,
  STREAM_BEATS
);

export const STREAM_LIVE: readonly Envelope[] = envelopes(
  STREAM_RUN.view.id,
  new Date(NOW - 3 * MINUTE + 23_000),
  STREAM_LIVE_BEATS,
  STREAM_RUN.events.length + 1
);

export const INVITE_RUN = fixtureRun(
  "invite",
  "devin",
  "Fix invite email matching",
  "acme/web",
  6,
  INVITE_BEATS,
  ENGINEERING
);

export const DONE_RUN = fixtureRun(
  "sync",
  "capy",
  "Write a poem using python",
  "Avazal",
  240,
  DONE_BEATS
);

export const FIXTURE_RUNS: readonly FixtureRun[] = [
  INVITE_RUN,
  STREAM_RUN,
  fixtureRun(
    "billing",
    "devin",
    "Rename billing webhook",
    "acme/api",
    45,
    REVIEW_BEATS
  ),
  DONE_RUN,
  fixtureRun(
    "dates",
    "claude",
    "Upgrade the date library",
    null,
    300,
    FAILED_BEATS
  ),
  fixtureRun(
    "audit",
    "capy",
    "Audit unused exports",
    "Avazal",
    1500,
    DONE_BEATS
  ),
];
