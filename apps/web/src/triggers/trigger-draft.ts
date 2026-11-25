import type { AgentPick } from "@avazal/schema/agents/runs/run";
import {
  type Trigger,
  TriggerDraft,
  type TriggerScope,
} from "@avazal/schema/ambient/triggers/trigger";
import type { Filter } from "@avazal/schema/filters/filter";
import { Option, Schema } from "effect";
import { isComplete } from "@/triggers/trigger-sentence";

export interface TriggerValues {
  readonly agent: AgentPick | null;
  readonly name: string;
  readonly prompt: string;
  readonly scope: TriggerScope;
  readonly when: readonly Filter[];
}

export const newValues = (scope: TriggerScope): TriggerValues => ({
  agent: null,
  name: "",
  prompt: "",
  scope,
  when: [],
});

export const valuesOf = ({
  agent,
  name,
  prompt,
  scope,
  when,
}: Trigger): TriggerValues => ({ agent, name, prompt, scope, when });

const decodeDraft = Schema.decodeUnknownOption(TriggerDraft);

export const draftOf = (values: TriggerValues) =>
  Option.getOrNull(
    decodeDraft({ ...values, when: values.when.filter(isComplete) })
  );
