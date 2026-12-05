import type { PersonRef } from "@/ledger/api/contract/person";
import type { SourceKind } from "@/ledger/api/contract/source";

export interface TriggerWhen {
  readonly id: string;
  readonly label: string;
  readonly source: SourceKind;
  readonly type: string;
}

export type TriggerStatus = "on" | "failing" | "paused";

export interface TriggerInput {
  readonly model: string;
  readonly name: string;
  readonly prompt: string;
  readonly when: readonly string[];
}

export interface Trigger {
  readonly createdAt: string;
  readonly enabled: boolean;
  readonly id: string;
  readonly lastFiredAt?: string;
  readonly model: string;
  readonly name: string;
  readonly owner: PersonRef;
  readonly prompt: string;
  readonly repository?: string;
  readonly status: TriggerStatus;
  readonly summary: string;
  readonly when: readonly TriggerWhen[];
}

export type RunAction = "dm" | "reply" | "post" | "nudge" | "plan";

export interface RunFailure {
  readonly reason: string;
  readonly source?: SourceKind;
  readonly waitingSince: string;
}

export interface TriggerRun {
  readonly action: RunAction;
  readonly at: string;
  readonly chain?: string;
  readonly channel?: string;
  readonly eventId: string;
  readonly failure?: RunFailure;
  readonly id: string;
  readonly object?: string;
  readonly person?: PersonRef;
  readonly status: "succeeded" | "failed";
  readonly triggerId: string;
  readonly triggerName: string;
}
