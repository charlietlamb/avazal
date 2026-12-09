import { DateTime } from "effect";
import type { EventId, FireId, TriggerId, WorkId } from "../schema/ids";
import type { LedgerTrigger } from "../schema/trigger";
import {
  MAX_PAST_MATCHES,
  type Run,
  type RunDestination,
  type RunStatus,
} from "../schema/trigger-runs";
import type { Candidate } from "./decide";
import { IN_AVAZAL, ME } from "./destinations";
import { INTERRUPTED } from "./store/fires-repository";
import type { StoredTrigger } from "./store/trigger-repository";

const utc = (date: Date | undefined) =>
  date === undefined ? null : DateTime.unsafeFromDate(date);

export const triggerView = (trigger: StoredTrigger): LedgerTrigger => ({
  ...trigger.draft,
  postIn: trigger.postIn ?? [],
  id: trigger.id,
  ownerId: trigger.ownerId,
  enabled: trigger.enabled,
  enabledAt: utc(trigger.enabledAt),
  lastRunAt: utc(trigger.lastRunAt),
  createdAt: DateTime.unsafeFromDate(trigger.createdAt),
});

export const GAVE_UP = "attempts_exhausted";

export const statusOf = (
  state: string,
  outcome: string | undefined,
  reason: string | undefined
): { readonly status: RunStatus; readonly reason: string | null } => {
  if (state === "pending" || state === "leased") {
    return { status: "pending", reason: null };
  }
  if (outcome === "unknown") {
    return {
      status: "unknown",
      reason: state === "failed" ? INTERRUPTED : (reason ?? null),
    };
  }
  if (state === "failed") {
    return { status: "not_sent", reason: reason ?? GAVE_UP };
  }
  return {
    status: outcome === "sent" ? "sent" : "not_sent",
    reason: reason ?? null,
  };
};

export interface RunFacts {
  readonly created_at: Date;
  readonly destination: string;
  readonly id: string;
  readonly outcome?: string;
  readonly reason?: string;
  readonly settled_at?: Date;
  readonly state: string;
  readonly trigger_id: string;
}

const destinationOf = (
  destination: string,
  label = destination
): RunDestination => {
  switch (destination) {
    case ME:
      return { _tag: "Me" };
    case IN_AVAZAL:
      return { _tag: "InAvazal" };
    default:
      return { _tag: "Channel", id: destination, name: label };
  }
};

export const runView = (
  row: RunFacts,
  source: Pick<Run, "chain" | "eventLabel" | "sourceUrl">,
  channelLabel?: string
): Run => ({
  id: row.id as FireId,
  triggerId: row.trigger_id as TriggerId,
  ...source,
  destination: destinationOf(row.destination, channelLabel),
  ...statusOf(row.state, row.outcome, row.reason),
  at: DateTime.unsafeFromDate(row.created_at),
  settledAt: utc(row.settled_at),
});

export interface Matched {
  readonly at: Date;
  readonly eventId: EventId;
  readonly workId: WorkId;
}

export const pastMatchesOf = (
  fires: readonly {
    readonly cause: string;
    readonly eventId: string;
    readonly workId: string;
  }[],
  found: readonly Candidate[]
): readonly Matched[] => {
  const at = new Map(
    found.map(({ eventId, facts }) => [eventId, facts.occurredAt])
  );
  const first = new Map<string, Matched>();
  for (const { cause, eventId, workId } of fires) {
    const when = at.get(eventId);
    const key = `${workId} ${cause}`;
    const seen = first.get(key);
    if (when !== undefined && (seen === undefined || when < seen.at)) {
      first.set(key, {
        at: when,
        eventId: eventId as EventId,
        workId: workId as WorkId,
      });
    }
  }
  return [...first.values()]
    .toSorted((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, MAX_PAST_MATCHES);
};
