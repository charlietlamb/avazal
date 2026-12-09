import { PAUSE_LABEL } from "@avazal/schema/ambient/triggers/pause-notice";
import type { TriggerScope } from "@avazal/schema/ambient/triggers/trigger";
import type { Trigger } from "@/triggers/trigger-model";
import {
  type RunEntry,
  type StatusTone,
  whenLabel,
} from "@/triggers/trigger-runs";

export const SCOPE_LABEL: Readonly<Record<TriggerScope, string>> = {
  team: "Team",
  personal: "Just you",
};

const SCOPES: readonly TriggerScope[] = ["team", "personal"];

export const pauseOf = ({ enabled, paused }: Trigger) =>
  enabled ? paused : null;

const groupsOf =
  (scopes: readonly TriggerScope[]) => (triggers: readonly Trigger[]) =>
    scopes.flatMap((scope) => {
      const rows = triggers.filter((trigger) => trigger.scope === scope);
      return rows.length === 0 ? [] : [{ rows, scope }];
    });

export const triggerGroups = groupsOf(SCOPES);

export const LEDGER_SCOPE_LABEL: Readonly<Record<TriggerScope, string>> = {
  team: "Organization",
  personal: "Personal",
};

export const LEDGER_SCOPES = [
  "personal",
  "team",
] as const satisfies readonly TriggerScope[];

export const ledgerTriggerGroups = groupsOf(LEDGER_SCOPES);

export interface TriggerState {
  readonly at: Date | null;
  readonly label: string;
  readonly tone: StatusTone;
}

const entryLabel = ({ fix, label, result, status }: RunEntry) =>
  status === "running"
    ? `${label} · ${result.toLowerCase()}`
    : (fix?.cause ?? result);

export const triggerState = (
  trigger: Trigger,
  latest: RunEntry | undefined
): TriggerState => {
  const paused = pauseOf(trigger);
  if (paused !== null) {
    return {
      at: paused.since,
      label: PAUSE_LABEL[paused.reason],
      tone: "paused",
    };
  }
  if (!trigger.enabled) {
    return {
      at: latest?.at ?? null,
      label: trigger.suggested ? "Suggested" : "Off",
      tone: "idle",
    };
  }
  return latest === undefined
    ? { at: null, label: "No runs yet", tone: "idle" }
    : { at: latest.at, label: entryLabel(latest), tone: latest.status };
};

export const titleState = (
  trigger: Trigger,
  latest: RunEntry | undefined,
  agent: string,
  now: Date
): Omit<TriggerState, "at"> => {
  const paused = pauseOf(trigger);
  if (paused !== null) {
    const why =
      paused.reason === "key_broken"
        ? `${agent} key stopped working`
        : PAUSE_LABEL[paused.reason];
    return { label: `Paused · ${why}`, tone: "paused" };
  }
  if (!trigger.enabled) {
    return { label: "Off", tone: "idle" };
  }
  return {
    label:
      latest === undefined
        ? "On · no runs yet"
        : `On · ran ${whenLabel(latest.at, now)}`,
    tone: "done",
  };
};

const JUST_FIRED_MS = 15 * 60 * 1000;

export const justFired = (entry: RunEntry | undefined, now: Date) =>
  entry !== undefined &&
  entry.run !== null &&
  (entry.endedAt === null ||
    now.getTime() - entry.endedAt.getTime() < JUST_FIRED_MS);
