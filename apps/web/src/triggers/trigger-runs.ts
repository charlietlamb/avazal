import { modelLabel } from "@avazal/harnesses/schema/models";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import { elapsed, isLive } from "@avazal/schema/agents/runs/describe";
import {
  changesOf,
  type ItemChange,
  type RouteDelivery,
  type RunView,
  type TriggerCause,
} from "@avazal/schema/agents/runs/run";
import type {
  SkipReason,
  TriggerSkip,
} from "@avazal/schema/ambient/triggers/skip";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import {
  dayLabel as nearDayLabel,
  shortAge,
} from "@avazal/ui/lib/time/time-label";
import { LEVEL_LABEL } from "@/triggers/sensitivity";
import type { ReportRoute } from "@/triggers/trigger-model";

export type EntryStatus =
  | "running"
  | "failed"
  | "undelivered"
  | "skipped"
  | "done"
  | "unconfirmed";

export type StatusTone = EntryStatus | "paused" | "idle";

export const STATUS_LABEL: Readonly<Record<EntryStatus, string>> = {
  running: "Running",
  failed: "Failed",
  undelivered: "Not delivered",
  skipped: "Skipped",
  done: "Done",
  unconfirmed: "Unconfirmed",
};

export interface RunWords {
  readonly labelOf?: (run: RunView, status: EntryStatus) => string | undefined;
  readonly labels: Readonly<Record<EntryStatus, string>>;
  readonly statuses: readonly EntryStatus[];
  readonly working: string;
}

export const AGENT_RUN_WORDS: RunWords = {
  labels: STATUS_LABEL,
  statuses: ["running", "failed", "undelivered", "skipped", "done"],
  working: "Working on it",
};

export const CAUSE_LABEL: Readonly<Record<TriggerCause, string>> = {
  message: "Message",
  schedule: "Schedule",
  manual: "Run now",
  retry: "Retry",
};

const SKIP_LABEL: Readonly<Record<SkipReason, string>> = {
  no_owner: "Its owner left the workspace",
  not_admin: "Its owner is no longer an admin",
  unreadable: "Couldn’t read the message",
  feature_off: "Triggers were off",
  key_broken: "The agent’s key stopped working",
  daily_limit: "Hit today’s run limit",
  agent_rejected: "The agent turned it down",
  overlap: "Already running on that thread",
  hourly_limit: "Hit the 6 an hour limit",
  below_sensitivity: "Close, but below the sensitivity",
  trivial: "Just an emoji or an ok",
};

export interface RunFix {
  readonly cause: string;
  readonly drafted: boolean;
  readonly retryable: boolean;
}

export interface RunEntry {
  readonly asked: number;
  readonly at: Date;
  readonly cause: TriggerCause;
  readonly changes: readonly ItemChange[];
  readonly dm: string | null;
  readonly endedAt: Date | null;
  readonly fix: RunFix | null;
  readonly key: string;
  readonly label: string;
  readonly result: string;
  readonly run: RunView | null;
  readonly skip: TriggerSkip | null;
  readonly status: EntryStatus;
  readonly triggerId: TriggerId;
}

const NO_REASON = "The agent stopped without saying why";

const statusOf = (run: RunView): EntryStatus => {
  if (isLive(run.state)) {
    return "running";
  }
  if (run.report?.failure?.uncertain) {
    return "unconfirmed";
  }
  if (run.state === "failed" || run.report?.failure) {
    return "failed";
  }
  return run.report?.deliveries.some(({ ok }) => !ok) ? "undelivered" : "done";
};

const missedDelivery = (run: RunView) =>
  run.report?.deliveries.find(({ ok }) => !ok);

const dmOf = (run: RunView) => {
  const sent = run.report?.deliveries.find(
    ({ ok, route }) => ok && route === "Me"
  );
  return sent === undefined ? null : (sent.reason ?? "Sent as a Slack DM");
};

const resultOf = (run: RunView, status: EntryStatus, words: RunWords) => {
  const summary = run.report?.summary ?? null;
  switch (status) {
    case "running":
      return run.state === "needs_input" ? "Waiting on you" : words.working;
    case "failed":
    case "unconfirmed":
      return run.report?.failure?.reason ?? NO_REASON;
    case "undelivered":
      return summary === null ? "Finished, couldn’t post" : summary;
    default:
      return summary ?? "Finished";
  }
};

const fixOf = (run: RunView, status: EntryStatus): RunFix | null => {
  const drafted = run.match?.drafted ?? false;
  if (status === "failed" || status === "unconfirmed") {
    const failure = run.report?.failure;
    return {
      cause: failure?.detail ?? failure?.reason ?? NO_REASON,
      drafted,
      retryable: status === "failed",
    };
  }
  if (status === "undelivered") {
    return {
      cause: missedDelivery(run)?.reason ?? "It wasn’t posted",
      drafted,
      retryable: true,
    };
  }
  return null;
};

export const runEntry = (
  run: RunView,
  words = AGENT_RUN_WORDS
): RunEntry | null => {
  if (run.triggerId === undefined) {
    return null;
  }
  const status = statusOf(run);
  return {
    asked: (run.match?.items ?? []).filter(({ ask }) => ask === true).length,
    at: run.createdAt,
    cause:
      run.cause ?? (run.source._tag === "ChatThread" ? "message" : "manual"),
    changes: changesOf(run),
    dm: dmOf(run),
    endedAt: status === "running" ? null : run.updatedAt,
    fix: fixOf(run, status),
    key: run.id,
    label: words.labelOf?.(run, status) ?? words.labels[status],
    result: resultOf(run, status, words),
    run,
    skip: null,
    status,
    triggerId: run.triggerId,
  };
};

export const skipEntry = (
  skip: TriggerSkip,
  words = AGENT_RUN_WORDS
): RunEntry => ({
  asked: 0,
  at: skip.at,
  cause: skip.fired._tag === "Due" ? "schedule" : "message",
  changes: [],
  dm: null,
  endedAt: null,
  fix: null,
  key: skip.id,
  label: words.labels.skipped,
  result:
    skip.reason === "below_sensitivity" && skip.wouldFireAt !== null
      ? `Close, would run at ${LEVEL_LABEL[skip.wouldFireAt]}`
      : SKIP_LABEL[skip.reason],
  run: null,
  skip,
  status: "skipped",
  triggerId: skip.triggerId,
});

export const runEntries = (
  runs: readonly RunView[],
  skips: readonly TriggerSkip[],
  words = AGENT_RUN_WORDS
): readonly RunEntry[] =>
  [
    ...runs.flatMap((run) => runEntry(run, words) ?? []),
    ...skips.map((skip) => skipEntry(skip, words)),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());

export const latestRuns = (entries: readonly RunEntry[]) => {
  const latest = new Map<TriggerId, RunEntry>();
  for (const entry of entries) {
    if (entry.run !== null && !latest.has(entry.triggerId)) {
      latest.set(entry.triggerId, entry);
    }
  }
  return latest;
};

const ROUTE_SENT: Readonly<Record<RouteDelivery["route"], string>> = {
  Me: "DM to you",
  Thread: "Thread reply",
  Channel: "Channel post",
  List: "List item",
};

export const sentTo = ({ run, status }: RunEntry) => {
  const sent = (run?.report?.deliveries ?? []).flatMap(({ ok, route }) =>
    ok ? [ROUTE_SENT[route]] : []
  );
  if (sent.length > 0) {
    return [...new Set(sent)].join(", ");
  }
  return status === "failed" || status === "undelivered" ? "Not sent" : null;
};

const TRAILING_STOP = /\.$/;

const lowerFirst = (text: string) =>
  `${text.charAt(0).toLowerCase()}${text.slice(1)}`.replace(TRAILING_STOP, "");

export const statusLine = ({ fix, label, result, status }: RunEntry) =>
  status === "done" || status === "running"
    ? label
    : `${label} · ${lowerFirst(fix?.cause ?? result)}`;

export const agentLine = ({ run }: RunEntry) => {
  if (run === null) {
    return null;
  }
  const { harness, model } = run;
  return {
    fallbackFrom: model?.fallbackFrom ?? null,
    harness,
    label:
      model === undefined
        ? HARNESS_INFO[harness].name
        : modelLabel(harness, model.id),
  };
};

export const durationOf = (entry: RunEntry, now: Date) =>
  entry.skip === null ? elapsed(entry.at, entry.endedAt ?? now) : "–";

export const fixLine = ({ cause, drafted }: RunFix) =>
  drafted ? `${cause.replace(TRAILING_STOP, "")} · saved as draft` : cause;

export interface RunFilters {
  readonly cause: TriggerCause | null;
  readonly status: EntryStatus | null;
  readonly triggerId: TriggerId | null;
}

export const filterEntries = (
  entries: readonly RunEntry[],
  { cause, status, triggerId }: RunFilters
) =>
  entries.filter(
    (entry) =>
      (cause === null || entry.cause === cause) &&
      (status === null || entry.status === status) &&
      (triggerId === null || entry.triggerId === triggerId)
  );

const DAY_MS = 24 * 60 * 60 * 1000;

const dayStart = (at: Date) =>
  new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime();

const dayLabel = (day: number, now: Date) => {
  const ago = Math.round((dayStart(now) - day) / DAY_MS);
  if (ago === 0) {
    return "Today";
  }
  if (ago === 1) {
    return "Yesterday";
  }
  return new Date(day).toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
};

const MINUTE_MS = 60 * 1000;

export const whenLabel = (at: Date, now: Date) => {
  const age = now.getTime() - at.getTime();
  if (age < MINUTE_MS) {
    return "just now";
  }
  return age < DAY_MS ? `${shortAge(at, now)} ago` : nearDayLabel(at, now);
};

export interface RunDay {
  readonly entries: readonly RunEntry[];
  readonly key: number;
  readonly label: string;
}

export const runDays = (
  entries: readonly RunEntry[],
  now: Date
): readonly RunDay[] => {
  const days = new Map<number, RunEntry[]>();
  for (const entry of entries) {
    const day = dayStart(entry.at);
    days.set(day, [...(days.get(day) ?? []), entry]);
  }
  return [...days].map(([key, list]) => ({
    entries: list,
    key,
    label: dayLabel(key, now),
  }));
};

export const draftConversation = (
  routes: readonly ReportRoute[],
  { match, source }: RunView
) => {
  if (!match?.drafted) {
    return null;
  }
  const channel = routes.find((route) => route._tag === "Channel");
  if (channel !== undefined) {
    return channel.conversationId;
  }
  return source._tag === "ChatThread" ? source.conversationId : null;
};
