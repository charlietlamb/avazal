import {
  LedgerTrigger,
  LedgerTriggerDraft,
} from "@avazal/ledger/schema/trigger";
import { Run } from "@avazal/ledger/schema/trigger-runs";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { RunReport, RunView } from "@avazal/schema/agents/runs/run";
import { DEFAULT_SENSITIVITY } from "@avazal/schema/ambient/policy";
import type {
  Trigger,
  TriggerDraft,
  WhenSources,
} from "@avazal/schema/ambient/triggers/trigger";
import { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { Data, DateTime, Option, Schema } from "effect";
import { slackRefsOf, viewRefsOf } from "@/triggers/ledger-channels";
import { AVAZAL } from "@/triggers/trigger-draft";

const RUN_PREFIX = "arun_";

const triggerIdOf = Schema.decodeUnknownSync(TriggerId);

export const decodeTrigger = Schema.decodeUnknownSync(LedgerTrigger);

export const decodeRun = Schema.decodeUnknownSync(Run);

export const encodeDraft = Schema.encodeSync(LedgerTriggerDraft);

const decodeDraft = Schema.decodeUnknownOption(LedgerTriggerDraft);

const dateOf = (at: DateTime.Utc | null) =>
  at === null ? null : DateTime.toDate(at);

export const ledgerDraftOf = ({
  name,
  prompt,
  refs = [],
  when,
}: Pick<TriggerDraft, "name" | "prompt" | "refs"> & {
  readonly when: WhenSources;
}) =>
  decodeDraft({
    name,
    scope: "personal",
    when: { sources: when.sources.filter(({ _tag }) => _tag === "Github") },
    prompt,
    ...(refs.length === 0 ? {} : { refs: slackRefsOf(refs) }),
    routes: [{ _tag: "Me" }],
  });

const viewRoutesOf = ({ refs, routes }: LedgerTriggerDraft) =>
  refs?.some(({ kind }) => kind === "channel") ? [] : routes;

export const viewDraft = (draft: LedgerTriggerDraft): TriggerDraft => ({
  agent: AVAZAL,
  name: draft.name,
  prompt: draft.prompt,
  ...(draft.refs === undefined ? {} : { refs: viewRefsOf(draft.refs) }),
  routes: viewRoutesOf(draft),
  scope: "personal",
  when: { sources: draft.when.sources, fitsPrompt: false },
});

class LedgerTriggerDraftInvalid extends Data.TaggedError(
  "LedgerTriggerDraftInvalid"
)<{
  readonly message: string;
}> {}

export const requireLedgerDraft = (draft: TriggerDraft) =>
  Option.getOrThrowWith(
    ledgerDraftOf(draft),
    () =>
      new LedgerTriggerDraftInvalid({
        message: "A Ledger trigger starts from one GitHub event.",
      })
  );

export const triggerView = (trigger: LedgerTrigger): Trigger => ({
  ...viewDraft(trigger),
  id: triggerIdOf(trigger.id),
  routes: viewRoutesOf(trigger),
  ownerId: trigger.ownerId,
  sensitivity: DEFAULT_SENSITIVITY,
  enabled: trigger.enabled,
  paused: null,
  lastRunAt: dateOf(trigger.lastRunAt),
  suggested: false,
});

const REASONS: Readonly<Record<string, string>> = {
  attempts_exhausted: "Gave up after several tries",
  destination_removed: "The note no longer mentions this channel",
  event_gone: "The event it matched is gone",
  no_longer_matches: "The chain no longer matches",
  no_slack_connection: "Connect Slack to get trigger DMs",
  slack_bot_not_connected: "Reconnect the Avazal bot in Slack",
  slack_channel_unavailable: "The Avazal bot can’t post in this channel",
  slack_reinstall_needed: "Reinstall the Avazal bot in Slack",
  trigger_off: "The trigger was off",
};

const SLACK_ERROR = "slack:";

const messageOf = ({ destination }: Run) =>
  destination._tag === "Me" ? "the DM" : `the post in #${destination.name}`;

const reasonText = (run: Run) => {
  if (run.reason === null) {
    return `Didn’t send ${messageOf(run)}`;
  }
  return run.reason.startsWith(SLACK_ERROR)
    ? `Slack refused ${messageOf(run)} (${run.reason.slice(SLACK_ERROR.length)})`
    : (REASONS[run.reason] ?? run.reason);
};

const reportOf = (run: Run, at: Date): RunReport | undefined => {
  const report = { summary: null, failure: null, outputs: [], deliveries: [] };
  switch (run.status) {
    case "pending":
      return;
    case "sent":
      return {
        ...report,
        deliveries: [
          { route: run.destination._tag, ok: true, reason: null, at },
        ],
      };
    case "unknown":
      return {
        ...report,
        failure: {
          reason: `Slack didn’t confirm ${messageOf(run)}, so it won’t be sent again in case it arrived`,
          detail: null,
          uncertain: true,
        },
      };
    default:
      return {
        ...report,
        failure: { reason: reasonText(run), detail: null },
      };
  }
};

const CHAIN_PATH = "/chains/";

const STATE = {
  pending: "queued",
  sent: "done",
  not_sent: "failed",
  unknown: "failed",
} as const satisfies Readonly<Record<Run["status"], RunView["state"]>>;

export const runView = (run: Run): RunView => {
  const createdAt = DateTime.toDate(run.at);
  const updatedAt = dateOf(run.settledAt) ?? createdAt;
  const report = reportOf(run, updatedAt);
  return {
    id: AgentRunId.make(`${RUN_PREFIX}${run.id}`),
    harness: "hoplite",
    connectionId: null,
    access: "credits",
    title: [
      run.chain.key,
      run.chain.title,
      ...(run.destination._tag === "Channel"
        ? [`#${run.destination.name}`]
        : []),
    ].join(" · "),
    target: null,
    state: STATE[run.status],
    externalUrl: `${CHAIN_PATH}${run.chain.id}`,
    replyId: null,
    source: { _tag: "Direct" },
    bound: false,
    requesterId: "",
    triggerId: triggerIdOf(run.triggerId),
    cause: "message",
    ...(report === undefined ? {} : { report }),
    lastSeq: 0,
    createdAt,
    updatedAt,
  };
};

export const fireIdOf = (runId: AgentRunId) => runId.slice(RUN_PREFIX.length);

export const chainIdOf = ({ externalUrl }: RunView) =>
  externalUrl?.startsWith(CHAIN_PATH)
    ? externalUrl.slice(CHAIN_PATH.length)
    : null;
