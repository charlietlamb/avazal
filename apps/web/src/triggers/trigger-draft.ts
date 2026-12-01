import {
  DEFAULT_SENSITIVITY,
  type TriggerSensitivity,
} from "@avazal/schema/ambient/policy";
import { WHEN_SOURCES } from "@avazal/schema/ambient/triggers/sources";
import {
  canRunTriggers,
  PRIVATE_PLACES,
  type ReportRoute,
  type Trigger,
  type TriggerAgent,
  TriggerDraft,
  type TriggerScope,
  type TriggerWhen,
  type WhenKind,
} from "@avazal/schema/ambient/triggers/trigger";
import type { Weekday } from "@avazal/schema/calendar/scheduling";
import type { Filter } from "@avazal/schema/filters/filter";
import { Option, Schema } from "effect";
import { type AgentOption, choiceOf } from "@/agents/composer/agent-choices";
import { EMPTY_PROMPT, type PromptValue } from "@/prompt/prompt-dom";
import { routesAllowed } from "@/triggers/trigger-routes";
import { isComplete } from "@/triggers/trigger-sentence";

export interface ScheduleValues {
  readonly at: string;
  readonly days: readonly Weekday[];
  readonly reads: readonly string[];
}

export const AVAZAL: TriggerAgent = { _tag: "Avazal" };

export interface TriggerValues {
  readonly agent: TriggerAgent;
  readonly conditions: readonly Filter[];
  readonly kind: WhenKind;
  readonly name: string;
  readonly prompt: PromptValue;
  readonly routes: readonly ReportRoute[];
  readonly schedule: ScheduleValues;
  readonly scope: TriggerScope;
  readonly sensitivity: TriggerSensitivity;
}

const NEW_SCHEDULE: ScheduleValues = {
  at: "09:00",
  days: ["monday", "tuesday", "wednesday", "thursday", "friday"],
  reads: [],
};

export const newValues = (scope: TriggerScope): TriggerValues => ({
  agent: AVAZAL,
  conditions: [],
  kind: "message",
  name: "",
  prompt: EMPTY_PROMPT,
  routes: WHEN_SOURCES.message.defaultRoutes,
  schedule: NEW_SCHEDULE,
  scope,
  sensitivity: DEFAULT_SENSITIVITY,
});

const withoutPrivatePlaces = (condition: Filter): readonly Filter[] => {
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
        conditions: values.conditions.flatMap(withoutPrivatePlaces),
        scope,
      };

const whenValues = (
  when: TriggerWhen
): Pick<TriggerValues, "conditions" | "kind" | "schedule"> =>
  when._tag === "Message"
    ? { kind: "message", conditions: when.conditions, schedule: NEW_SCHEDULE }
    : {
        kind: "schedule",
        conditions: [],
        schedule: { at: when.at, days: when.days, reads: when.reads },
      };

export const valuesOf = ({
  agent,
  name,
  prompt,
  refs = [],
  routes = [],
  scope,
  sensitivity = DEFAULT_SENSITIVITY,
  when,
}: Pick<Trigger, "agent" | "name" | "prompt" | "scope" | "when"> &
  Pick<TriggerDraft, "refs" | "routes" | "sensitivity">): TriggerValues => ({
  agent: agent ?? AVAZAL,
  name,
  prompt: { text: prompt, refs },
  routes,
  scope,
  sensitivity,
  ...whenValues(when),
});

export const draftFrom = ({
  agent,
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
        name,
        prompt,
        ...(refs === undefined ? {} : { refs }),
        routes,
        scope,
        sensitivity,
        when,
      };

const whenOf = ({ conditions, kind, schedule }: TriggerValues) =>
  kind === "message"
    ? { _tag: "Message", conditions: conditions.filter(isComplete) }
    : { _tag: "Schedule", ...schedule };

const decodeDraft = Schema.decodeUnknownOption(TriggerDraft);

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
          routes: routesAllowed(values.kind, values.routes),
          scope: values.scope,
          sensitivity: values.sensitivity,
          when: whenOf(values),
        })
      )
    : null;
