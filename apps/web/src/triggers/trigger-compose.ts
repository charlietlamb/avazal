import { DEFAULT_SENSITIVITY } from "@avazal/schema/ambient/policy";
import { isPlaceId } from "@avazal/schema/ambient/triggers/prompt";
import type { ReportRoute } from "@avazal/schema/ambient/triggers/trigger";
import type { Filter } from "@avazal/schema/filters/filter";
import type { FilterField } from "@avazal/ui/lib/table-toolbar/filter-field";
import { clockLabel, daysLabel } from "@/triggers/schedule-days";
import { LEVEL_LABEL } from "@/triggers/sensitivity";
import type { TriggerValues } from "@/triggers/trigger-draft";
import { type RouteNames, routeLabel } from "@/triggers/trigger-routes";
import { clauseLabel, clausesOf } from "@/triggers/trigger-sentence";

type WhenValues = Pick<TriggerValues, "conditions" | "kind" | "schedule">;

const JUDGED = new Set([
  "type",
  "priority",
  "label",
  "about",
  "item",
  "prompt",
]);

const judges = (conditions: readonly Filter[]) =>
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
  { conditions, kind, schedule }: WhenValues,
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
  return [leadOf(conditions, fields), ...places].join(" ");
};

const routesLabel = (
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

const sensitivityLabel = ({ conditions, kind, sensitivity }: TriggerValues) =>
  kind === "message" &&
  (judges(conditions) || sensitivity !== DEFAULT_SENSITIVITY)
    ? LEVEL_LABEL[sensitivity]
    : null;

export interface ChipNames {
  readonly byId: ReadonlyMap<string, FilterField>;
  readonly names: RouteNames;
}

export const resolvedLabel = (
  values: TriggerValues,
  { byId, names }: ChipNames,
  agent?: string
) =>
  [
    whenLabel(values, byId),
    routesLabel(values.routes, names),
    sensitivityLabel(values),
    agent,
  ]
    .filter((label) => label !== null && label !== undefined)
    .join(" · ");

const WATCHES = new Set(["where", "from"]);

export const missingOf = ({ conditions, kind, routes }: TriggerValues) => ({
  when:
    kind === "message" &&
    !conditions.some(
      ({ fieldId, op }) => WATCHES.has(fieldId) && op._tag === "Is"
    ),
  routes: routes.length === 0,
});

export const missingHint = (missing: ReturnType<typeof missingOf>) => {
  if (missing.when) {
    return "Mention a #channel or a time";
  }
  return missing.routes ? "Say where it goes, like “DM me”" : null;
};
