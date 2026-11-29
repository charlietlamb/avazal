import type { AgentPick } from "@avazal/schema/agents/runs/run";
import {
  conditionsOf,
  pickOf,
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
}: Trigger): TriggerValues => ({
  agent: pickOf(agent),
  name,
  prompt,
  scope,
  when: conditionsOf(when),
});

const decodeDraft = Schema.decodeUnknownOption(TriggerDraft);

export const draftOf = ({ agent, when, ...values }: TriggerValues) =>
  Option.getOrNull(
    decodeDraft({
      ...values,
      agent: agent === null ? null : { _tag: "Connected", ...agent },
      when: { _tag: "Message", conditions: when.filter(isComplete) },
    })
  );
