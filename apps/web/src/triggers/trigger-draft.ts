import {
  DEFAULT_SENSITIVITY,
  type TriggerSensitivity,
} from "@avazal/schema/ambient/policy";
import {
  canRunTriggers,
  type MessageWhen,
  PRIVATE_PLACES,
  type TriggerAgent,
  type TriggerCondition,
  type TriggerScope,
  WHEN_ROUTES,
  TriggerDraft as WorkspaceDraft,
} from "@avazal/schema/ambient/triggers/trigger";
import { picked, toggle } from "@avazal/triggers/schema/selection";
import { Option, Schema } from "effect";
import { type AgentOption, choiceOf } from "@/agents/composer/agent-choices";
import { EMPTY_PROMPT, type PromptValue } from "@/prompt/prompt-dom";
import type {
  ReportRoute,
  Trigger,
  TriggerDraft,
  TriggerSource,
} from "@/triggers/trigger-model";
import { routesAllowed } from "@/triggers/trigger-routes";
import { isComplete } from "@/triggers/trigger-sentence";
import { NO_WHEN, type WhenValues } from "@/triggers/when-values";

export const AVAZAL: TriggerAgent = { _tag: "Avazal" };

export interface TriggerValues {
  readonly agent: TriggerAgent;
  readonly condition?: string;
  readonly name: string;
  readonly prompt: PromptValue;
  readonly routes: readonly ReportRoute[];
  readonly scope: TriggerScope;
  readonly sensitivity: TriggerSensitivity;
  readonly when: WhenValues;
}

export const newValues = (scope: TriggerScope): TriggerValues => ({
  agent: AVAZAL,
  name: "",
  prompt: EMPTY_PROMPT,
  routes: WHEN_ROUTES.message.defaultRoutes,
  scope,
  sensitivity: DEFAULT_SENSITIVITY,
  when: NO_WHEN,
});

const withoutPrivatePlaces = (
  condition: TriggerCondition
): readonly TriggerCondition[] => {
  if (condition.fieldId !== "where" || condition.op._tag !== "Is") {
    return [condition];
  }
  const values = condition.op.values.filter(
    (value) => !PRIVATE_PLACES.includes(value)
  );
  return values.length === 0
    ? []
    : [{ ...condition, op: { _tag: "Is", values } }];
};

const teamMessage = (message: MessageWhen): MessageWhen => ({
  ...message,
  events:
    picked(message.events).includes("direct") &&
    picked(message.events).length > 1
      ? toggle(message.events, "direct")
      : message.events,
  conditions: message.conditions.flatMap(withoutPrivatePlaces),
});

const teamSource = (source: TriggerSource): TriggerSource =>
  source._tag === "Message" ? teamMessage(source) : source;

const sharedAgent = (
  agent: TriggerAgent,
  sharedConnectionIds: readonly string[]
) =>
  agent._tag === "Avazal" || sharedConnectionIds.includes(agent.connectionId)
    ? agent
    : AVAZAL;

export const withScope = (
  values: TriggerValues,
  scope: TriggerScope,
  sharedConnectionIds: readonly string[]
): TriggerValues =>
  scope === "personal"
    ? { ...values, scope }
    : {
        ...values,
        agent: sharedAgent(values.agent, sharedConnectionIds),
        scope,
        when: { ...values.when, sources: values.when.sources.map(teamSource) },
      };

export const valuesOf = ({
  agent,
  condition,
  name,
  prompt,
  refs = [],
  routes = [],
  scope,
  sensitivity = DEFAULT_SENSITIVITY,
  when,
}: Pick<Trigger, "agent" | "name" | "prompt" | "scope" | "when"> &
  Pick<
    TriggerDraft,
    "condition" | "refs" | "routes" | "sensitivity"
  >): TriggerValues => ({
  agent: agent ?? AVAZAL,
  ...(condition === undefined ? {} : { condition }),
  name,
  prompt: { text: prompt, refs },
  routes,
  scope,
  sensitivity,
  when,
});

export const draftFrom = ({
  agent,
  condition,
  name,
  prompt,
  refs,
  routes,
  scope,
  sensitivity,
  when,
}: Trigger): TriggerDraft | null =>
  agent === null
    ? null
    : {
        agent,
        ...(condition === undefined ? {} : { condition }),
        name,
        prompt,
        ...(refs === undefined ? {} : { refs }),
        routes,
        scope,
        sensitivity,
        when,
      };

const completeSource = (source: TriggerSource): TriggerSource =>
  source._tag === "Message"
    ? { ...source, conditions: source.conditions.filter(isComplete) }
    : source;

const decodeDraft = Schema.decodeUnknownOption(WorkspaceDraft);

export const runnableAgent = (
  agent: TriggerAgent,
  options: readonly AgentOption[]
): TriggerAgent => {
  const [first] = options;
  return canRunTriggers(agent) || first === undefined
    ? agent
    : { _tag: "Connected", ...choiceOf(first, null).pick };
};

export const draftOf = (values: TriggerValues) =>
  canRunTriggers(values.agent)
    ? Option.getOrNull(
        decodeDraft({
          agent: values.agent,
          name: values.name,
          prompt: values.prompt.text,
          ...(values.prompt.refs.length === 0
            ? {}
            : { refs: values.prompt.refs }),
          routes: routesAllowed(values.when, values.routes),
          scope: values.scope,
          sensitivity: values.sensitivity,
          when: {
            sources: values.when.sources.map(completeSource),
            fitsPrompt: values.when.fitsPrompt,
          },
        })
      )
    : null;
