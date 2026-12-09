import {
  GMAIL_RESULT,
  LedgerTrigger,
  LedgerTriggerDraft,
  type LedgerTriggerScope,
} from "@avazal/ledger/schema/trigger";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { RunReport, RunView } from "@avazal/schema/agents/runs/run";
import { DEFAULT_SENSITIVITY } from "@avazal/schema/ambient/policy";
import type { TriggerScope } from "@avazal/schema/ambient/triggers/trigger";
import { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { Data, DateTime, Option, Schema } from "effect";
import { IN_AVAZAL } from "@/triggers/gmail-trigger";
import { slackRefsOf, viewRefsOf } from "@/triggers/ledger-channels";
import { type LedgerRun, ledgerRunSource } from "@/triggers/ledger-run-source";
import { slackSourceOf, viewSourceOf } from "@/triggers/ledger-trigger-source";
import { AVAZAL } from "@/triggers/trigger-draft";
import type {
  Trigger,
  TriggerDraft,
  WhenSources,
} from "@/triggers/trigger-model";

const RUN_PREFIX = "arun_";

const triggerIdOf = Schema.decodeUnknownSync(TriggerId);

export const decodeTrigger = Schema.decodeUnknownSync(LedgerTrigger);

export const encodeDraft = Schema.encodeSync(LedgerTriggerDraft);

const decodeDraft = Schema.decodeUnknownOption(LedgerTriggerDraft);

const ledgerScopeOf = (scope: TriggerScope) =>
  scope === "team" ? "organization" : "personal";

const viewScopeOf = (scope: LedgerTriggerScope): TriggerScope =>
  scope === "organization" ? "team" : "personal";

const dateOf = (at: DateTime.Utc | null) =>
  at === null ? null : DateTime.toDate(at);

export const ledgerDraftOf = ({
  condition,
  name,
  prompt,
  refs = [],
  scope,
  when,
}: Pick<TriggerDraft, "condition" | "name" | "prompt" | "refs" | "scope"> & {
  readonly when: WhenSources;
}) => {
  const [source] = when.sources;
  if (source?._tag === "GmailReceived") {
    return decodeDraft({
      name,
      scope: "personal",
      when,
      prompt: GMAIL_RESULT,
      routes: [IN_AVAZAL],
    });
  }
  return decodeDraft({
    name,
    scope: ledgerScopeOf(scope),
    when: { sources: when.sources.map(slackSourceOf) },
    ...(condition === undefined ? {} : { condition }),
    prompt,
    ...(refs.length === 0 ? {} : { refs: slackRefsOf(refs) }),
    routes: [{ _tag: "Me" }],
  });
};

const viewRoutesOf = ({ refs, routes }: LedgerTriggerDraft) =>
  refs?.some(({ kind }) => kind === "channel") ? [] : routes;

class LedgerTriggerDraftInvalid extends Data.TaggedError(
  "LedgerTriggerDraftInvalid"
)<{
  readonly message: string;
}> {}

export const viewDraft = (
  draft: LedgerTriggerDraft
): TriggerDraft & Pick<Trigger, "routes"> => {
  const [source] = draft.when.sources;
  return {
    agent: AVAZAL,
    name: draft.name,
    ...(draft.condition === undefined ? {} : { condition: draft.condition }),
    prompt: draft.prompt,
    ...(draft.refs === undefined ? {} : { refs: viewRefsOf(draft.refs) }),
    routes: viewRoutesOf(draft),
    scope: viewScopeOf(draft.scope),
    when: { sources: [viewSourceOf(source)], fitsPrompt: false },
  };
};

export const requireLedgerDraft = (draft: TriggerDraft) =>
  Option.getOrThrowWith(
    ledgerDraftOf(draft),
    () =>
      new LedgerTriggerDraftInvalid({
        message: "A Ledger trigger starts from one event.",
      })
  );

export const triggerView = (trigger: LedgerTrigger): Trigger => ({
  ...viewDraft(trigger),
  id: triggerIdOf(trigger.id),
  ownerId: trigger.ownerId,
  sensitivity: DEFAULT_SENSITIVITY,
  enabled: trigger.enabled,
  paused: null,
  lastRunAt: dateOf(trigger.lastRunAt),
  suggested: false,
});

const REASONS: Readonly<Record<string, string>> = {
  agent_held: "Avazal decided there was nothing to send yet",
  attempts_exhausted: "Gave up after several tries",
  destination_removed: "The note no longer mentions this channel",
  event_gone: "The event it matched is gone",
  no_longer_matches: "The chain no longer matches",
  no_slack_connection: "Connect Slack to get trigger DMs",
  slack_bot_not_connected: "Reconnect the Avazal bot in Slack",
  slack_channel_unavailable: "The Avazal bot can’t post in this channel",
  slack_not_in_channel:
    "Avazal isn’t in this channel. Type /invite @Avazal there",
  slack_reinstall_needed: "Reinstall the Avazal bot in Slack",
  trigger_off: "The trigger was off",
};

const SLACK_ERROR = "slack:";

const messageOf = ({ destination }: LedgerRun) => {
  switch (destination._tag) {
    case "Channel":
      return `the post in #${destination.name}`;
    case "InAvazal":
      return "the result in Avazal";
    default:
      return "the DM";
  }
};

const reasonText = (run: LedgerRun) => {
  if (run.reason === null) {
    return `Didn’t send ${messageOf(run)}`;
  }
  return run.reason.startsWith(SLACK_ERROR)
    ? `Slack refused ${messageOf(run)} (${run.reason.slice(SLACK_ERROR.length)})`
    : (REASONS[run.reason] ?? run.reason);
};

const reportOf = (run: LedgerRun, at: Date): RunReport | undefined => {
  const report = { summary: null, failure: null, outputs: [], deliveries: [] };
  switch (run.status) {
    case "pending":
      return;
    case "sent":
      if (run.destination._tag === "InAvazal") {
        return { ...report, summary: GMAIL_RESULT };
      }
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

const STATE = {
  pending: "queued",
  sent: "done",
  not_sent: "failed",
  unknown: "failed",
} as const satisfies Readonly<Record<LedgerRun["status"], RunView["state"]>>;

export const runView = (run: LedgerRun): RunView => {
  const createdAt = DateTime.toDate(run.at);
  const updatedAt = dateOf(run.settledAt) ?? createdAt;
  const report = reportOf(run, updatedAt);
  const { title, externalUrl } =
    run.destination._tag === "InAvazal"
      ? { title: GMAIL_RESULT, externalUrl: null }
      : ledgerRunSource(run);
  return {
    id: AgentRunId.make(`${RUN_PREFIX}${run.id}`),
    harness: "hoplite",
    connectionId: null,
    access: "credits",
    title: [
      title,
      ...(run.destination._tag === "Channel"
        ? [`#${run.destination.name}`]
        : []),
    ].join(" · "),
    target: null,
    state: STATE[run.status],
    externalUrl,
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
