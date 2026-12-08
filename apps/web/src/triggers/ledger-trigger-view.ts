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
  when,
}: Pick<TriggerDraft, "name" | "prompt"> & { readonly when: WhenSources }) =>
  decodeDraft({
    name,
    scope: "personal",
    when: { sources: when.sources.filter(({ _tag }) => _tag === "Github") },
    prompt,
    routes: [{ _tag: "Me" }],
  });

export const viewDraft = ({
  name,
  prompt,
  routes,
  when,
}: LedgerTriggerDraft): TriggerDraft => ({
  agent: AVAZAL,
  name,
  prompt,
  routes,
  scope: "personal",
  when: { sources: when.sources, fitsPrompt: false },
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
  routes: trigger.routes,
  ownerId: trigger.ownerId,
  sensitivity: DEFAULT_SENSITIVITY,
  enabled: trigger.enabled,
  paused: null,
  lastRunAt: dateOf(trigger.lastRunAt),
  suggested: false,
});

const REASONS: Readonly<Record<string, string>> = {
  attempts_exhausted: "Gave up after several tries",
  event_gone: "The event it matched is gone",
  no_longer_matches: "The chain no longer matches",
  no_slack_connection: "Connect Slack to get trigger DMs",
  slack_bot_not_connected: "Reconnect the Avazal bot in Slack",
  slack_reinstall_needed: "Reinstall the Avazal bot in Slack",
  trigger_off: "The trigger was off",
};

const SLACK_ERROR = "slack:";

const MAYBE_SENT =
  "Slack didn’t confirm the DM, so it won’t be sent again in case it arrived";

const reasonText = (reason: string | null) => {
  if (reason === null) {
    return "The DM wasn’t sent";
  }
  return reason.startsWith(SLACK_ERROR)
    ? `Slack refused the DM (${reason.slice(SLACK_ERROR.length)})`
    : (REASONS[reason] ?? reason);
};

const reportOf = (run: Run, at: Date): RunReport | undefined => {
  const report = { summary: null, failure: null, outputs: [], deliveries: [] };
  switch (run.status) {
    case "pending":
      return;
    case "sent":
      return {
        ...report,
        deliveries: [{ route: "Me", ok: true, reason: null, at }],
      };
    case "unknown":
      return {
        ...report,
        failure: { reason: MAYBE_SENT, detail: null, uncertain: true },
      };
    default:
      return {
        ...report,
        failure: { reason: reasonText(run.reason), detail: null },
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
    title: `${run.chain.key} · ${run.chain.title}`,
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
