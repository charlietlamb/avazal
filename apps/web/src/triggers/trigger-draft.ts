import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import type { AgentPick } from "@avazal/schema/agents/runs/run";
import {
  type Trigger,
  TriggerDraft,
  type TriggerScope,
} from "@avazal/schema/ambient/triggers/trigger";
import type { Conversation } from "@avazal/schema/chat/chat";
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

export interface TriggerTemplate {
  readonly harness: HarnessId;
  readonly id: string;
  readonly name: string;
  readonly prompt: string;
  readonly when: readonly Filter[];
}

const is = (fieldId: string, ...values: string[]): Filter => ({
  fieldId,
  op: { _tag: "Is", values },
});

export const TRIGGER_TEMPLATES: readonly TriggerTemplate[] = [
  {
    id: "bugs",
    name: "Bugs to Claude Code",
    harness: "claude",
    when: [
      is("priority", "attention"),
      is("type", "bug"),
      is("where", "support"),
    ],
    prompt: "Find the cause and open a draft PR.",
  },
  {
    id: "features",
    name: "Feature specs",
    harness: "codex",
    when: [is("type", "feature_request"), is("where", "product-feedback")],
    prompt: "Write a short spec for this request and open a draft PR.",
  },
  {
    id: "incidents",
    name: "Incident summaries",
    harness: "claude",
    when: [is("priority", "urgent"), is("where", "@slack-connect")],
    prompt: "Summarise the incident, its impact and the likely cause.",
  },
];

export const templateOf = (id: string | undefined) =>
  TRIGGER_TEMPLATES.find((template) => template.id === id);

const resolvePlaces = (
  filter: Filter,
  channels: readonly Conversation[]
): Filter => {
  if (filter.fieldId !== "where" || filter.op._tag !== "Is") {
    return filter;
  }
  const values = filter.op.values.flatMap((value) => {
    if (value.startsWith("@")) {
      return [value];
    }
    const channel = channels.find(({ name }) => name === value);
    return channel === undefined ? [] : [channel.id];
  });
  return { ...filter, op: { _tag: "Is", values } };
};

export const newValues = ({
  agent,
  channels,
  scope,
  template,
}: {
  readonly agent: AgentPick | null;
  readonly channels: readonly Conversation[];
  readonly scope: TriggerScope;
  readonly template: TriggerTemplate | undefined;
}): TriggerValues => ({
  agent,
  name: template?.name ?? "",
  prompt: template?.prompt ?? "",
  scope,
  when: (template?.when ?? [])
    .map((filter) => resolvePlaces(filter, channels))
    .filter(isComplete),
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
