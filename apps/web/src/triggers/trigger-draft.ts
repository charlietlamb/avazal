import type { AgentPick } from "@avazal/schema/agents/runs/run";
import {
  DEFAULT_SENSITIVITY,
  type TriggerSensitivity,
} from "@avazal/schema/ambient/policy";
import { WHEN_SOURCES } from "@avazal/schema/ambient/triggers/sources";
import {
  PRIVATE_PLACES,
  pickOf,
  type ReportRoute,
  type Trigger,
  TriggerDraft,
  type TriggerScope,
  type TriggerWhen,
  type WhenKind,
} from "@avazal/schema/ambient/triggers/trigger";
import type { Weekday } from "@avazal/schema/calendar/scheduling";
import type { Filter } from "@avazal/schema/filters/filter";
import { Option, Schema } from "effect";
import { routesAllowed } from "@/triggers/trigger-routes";
import { isComplete } from "@/triggers/trigger-sentence";

export interface ScheduleValues {
  readonly at: string;
  readonly days: readonly Weekday[];
  readonly reads: readonly string[];
}

export interface TriggerValues {
  readonly agent: AgentPick | null;
  readonly conditions: readonly Filter[];
  readonly kind: WhenKind;
  readonly name: string;
  readonly prompt: string;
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
  agent: null,
  conditions: [],
  kind: "message",
  name: "",
  prompt: "",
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

const sharedPick = (
  agent: AgentPick | null,
  sharedConnectionIds: readonly string[]
) =>
  agent !== null && sharedConnectionIds.includes(agent.connectionId)
    ? agent
    : null;

export const withScope = (
  values: TriggerValues,
  scope: TriggerScope,
  sharedConnectionIds: readonly string[]
): TriggerValues =>
  scope === "personal"
    ? { ...values, scope }
    : {
        ...values,
        agent: sharedPick(values.agent, sharedConnectionIds),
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
  routes = [],
  scope,
  sensitivity = DEFAULT_SENSITIVITY,
  when,
}: Pick<Trigger, "agent" | "name" | "prompt" | "scope" | "when"> &
  Pick<TriggerDraft, "routes" | "sensitivity">): TriggerValues => ({
  agent: pickOf(agent),
  name,
  prompt,
  routes,
  scope,
  sensitivity,
  ...whenValues(when),
});

export const draftFrom = ({
  agent,
  name,
  prompt,
  routes,
  scope,
  sensitivity,
  when,
}: Trigger): TriggerDraft | null =>
  agent === null
    ? null
    : { agent, name, prompt, routes, scope, sensitivity, when };

const whenOf = ({ conditions, kind, schedule }: TriggerValues) =>
  kind === "message"
    ? { _tag: "Message", conditions: conditions.filter(isComplete) }
    : { _tag: "Schedule", ...schedule };

const decodeDraft = Schema.decodeUnknownOption(TriggerDraft);

export const draftOf = (values: TriggerValues) =>
  Option.getOrNull(
    decodeDraft({
      agent:
        values.agent === null ? null : { _tag: "Connected", ...values.agent },
      name: values.name,
      prompt: values.prompt,
      routes: routesAllowed(values.kind, values.routes),
      scope: values.scope,
      sensitivity: values.sensitivity,
      when: whenOf(values),
    })
  );
