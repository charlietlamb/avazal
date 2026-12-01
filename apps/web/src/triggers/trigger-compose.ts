import { isPlaceId } from "@avazal/schema/ambient/triggers/prompt";
import type {
  ReportRoute,
  TriggerAgent,
} from "@avazal/schema/ambient/triggers/trigger";
import type { Filter } from "@avazal/schema/filters/filter";
import type { FilterField } from "@avazal/ui/lib/table-toolbar/filter-field";
import { clockLabel, daysLabel } from "@/triggers/schedule-days";
import { LEVEL_LABEL } from "@/triggers/sensitivity";
import type { TriggerValues } from "@/triggers/trigger-draft";
import {
  type RouteNames,
  routeLabel,
  routesAllowed,
} from "@/triggers/trigger-routes";
import { clauseLabel, clausesOf } from "@/triggers/trigger-sentence";

export type WhenValues = Pick<
  TriggerValues,
  "conditions" | "kind" | "schedule" | "sensitivity"
>;

export interface Pins {
  readonly agent?: TriggerAgent;
  readonly routes?: readonly ReportRoute[];
  readonly when?: WhenValues;
}

export type ChipId = keyof Pins;

export const whenOf = ({
  conditions,
  kind,
  schedule,
  sensitivity,
}: WhenValues): WhenValues => ({ conditions, kind, schedule, sensitivity });

export const pinnedValues = (
  base: TriggerValues,
  { agent, routes, when }: Pins
): TriggerValues => {
  const pinned: TriggerValues = {
    ...base,
    ...when,
    ...(agent === undefined ? {} : { agent }),
    ...(routes === undefined ? {} : { routes }),
  };
  return { ...pinned, routes: routesAllowed(pinned.kind, pinned.routes) };
};

export const unpin = (pins: Pins, chip: ChipId): Pins =>
  Object.fromEntries(Object.entries(pins).filter(([key]) => key !== chip));

const JUDGED = new Set([
  "type",
  "priority",
  "label",
  "about",
  "item",
  "prompt",
]);

export const judges = (conditions: readonly Filter[]) =>
  conditions.some(({ fieldId }) => JUDGED.has(fieldId));

const placeLabel = (id: string, label: string) =>
  isPlaceId(id) ? label : `#${label}`;

const opValues =
  (tag: "Is" | "IsNot") =>
  ({ op }: Filter) =>
    op._tag === tag ? op.values : [];

const labelsOf = (
  conditions: readonly Filter[],
  fieldId: string,
  fields: ReadonlyMap<string, FilterField>,
  tag: "Is" | "IsNot" = "Is"
) =>
  conditions
    .filter((condition) => condition.fieldId === fieldId)
    .flatMap(opValues(tag))
    .map((value) => {
      const label = fields.get(fieldId)?.valueLabel(value) ?? value;
      return fieldId === "where" ? placeLabel(value, label) : label;
    });

const KIND_CLAUSES = new Set(["kind", "label", "about"]);

const leadOf = (
  conditions: readonly Filter[],
  fields: ReadonlyMap<string, FilterField>
) => {
  const kind = clausesOf(conditions).find(({ key }) => KIND_CLAUSES.has(key));
  if (kind !== undefined) {
    return clauseLabel(kind, fields);
  }
  return judges(conditions) ? "Matching messages" : "New messages";
};

const PLACE_WORDS = [
  ["where", "Is", "in"],
  ["where", "IsNot", "not in"],
  ["from", "Is", "from"],
  ["from", "IsNot", "not from"],
  ["item", "Is", "about items in"],
] as const;

export const whenLabel = (
  { conditions, kind, schedule, sensitivity }: WhenValues,
  fields: ReadonlyMap<string, FilterField>
): string | null => {
  if (kind === "schedule") {
    return `${daysLabel(schedule.days)} at ${clockLabel(schedule.at)}`;
  }
  if (conditions.length === 0) {
    return null;
  }
  const places = PLACE_WORDS.flatMap(([fieldId, tag, word]) => {
    const labels = labelsOf(conditions, fieldId, fields, tag);
    return labels.length === 0 ? [] : [`${word} ${labels.join(", ")}`];
  });
  const label = [leadOf(conditions, fields), ...places].join(" ");
  return judges(conditions) ? `${label} · ${LEVEL_LABEL[sensitivity]}` : label;
};

export interface ChipNames {
  readonly byId: ReadonlyMap<string, FilterField>;
  readonly names: RouteNames;
}

export const chipsLabel = (
  values: TriggerValues,
  { byId, names }: ChipNames,
  agent: string
) =>
  [whenLabel(whenOf(values), byId), routesLabel(values.routes, names), agent]
    .filter((label) => label !== null)
    .join(" · ");

export const routesLabel = (
  routes: readonly ReportRoute[],
  names: RouteNames
): string | null => {
  const [first, ...rest] = routes;
  if (first === undefined) {
    return null;
  }
  const label = routeLabel(first, names);
  return rest.length === 0 ? label : `${label} +${rest.length}`;
};
