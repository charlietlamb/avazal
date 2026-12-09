import type { TriggerCause } from "@avazal/schema/agents/runs/run";
import {
  TriggerDraft,
  type TriggerScope,
} from "@avazal/schema/ambient/triggers/trigger";
import { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { Option, Schema } from "effect";
import {
  CAUSE_LABEL,
  type EntryStatus,
  STATUS_LABEL,
} from "@/triggers/trigger-runs";

type Search = Record<string, unknown>;

export interface TriggersSearch {
  readonly cause?: TriggerCause;
  readonly compose?: "new";
  readonly describe?: string;
  readonly of?: TriggerId;
  readonly run?: string;
  readonly status?: EntryStatus;
  readonly trigger?: TriggerId;
  readonly view?: "runs";
}

const triggerIdOf = (value: unknown) =>
  Option.getOrUndefined(Schema.decodeUnknownOption(TriggerId)(value));

const keyOf = <Key extends string>(
  labels: Readonly<Record<Key, string>>,
  value: unknown
) =>
  typeof value === "string" && Object.hasOwn(labels, value)
    ? (value as Key)
    : undefined;

export const validateLedgerTriggersSearch = (
  search: Search
): Pick<TriggersSearch, "compose" | "describe" | "trigger"> => ({
  compose: search.compose === "new" ? "new" : undefined,
  describe:
    typeof search.describe === "string" && search.describe.trim() !== ""
      ? search.describe
      : undefined,
  trigger: triggerIdOf(search.trigger),
});

export const validateTriggersSearch = (search: Search): TriggersSearch => ({
  ...validateLedgerTriggersSearch(search),
  cause: keyOf(CAUSE_LABEL, search.cause),
  status: keyOf(STATUS_LABEL, search.status),
  of: triggerIdOf(search.of),
  run: typeof search.run === "string" ? search.run : undefined,
  view: search.view === "runs" ? "runs" : undefined,
});

export interface EditTriggerSearch {
  readonly detailed?: true;
  readonly tab?: "runs";
}

export const validateEditTriggerSearch = (
  search: Search
): EditTriggerSearch => ({
  ...(search.detailed === true || search.detailed === "true"
    ? { detailed: true }
    : {}),
  ...(search.tab === "runs" ? { tab: "runs" } : {}),
});

export interface NewTriggerSearch {
  readonly draft?: TriggerDraft;
  readonly scope?: TriggerScope;
}

const decodeDraft = Schema.decodeUnknownOption(TriggerDraft);

export const validateNewTriggerSearch = (search: Search): NewTriggerSearch => ({
  draft: Option.getOrUndefined(decodeDraft(search.draft)),
  scope: search.scope === "team" ? "team" : undefined,
});
