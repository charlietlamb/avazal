import { DEFAULT_SENSITIVITY } from "@avazal/schema/ambient/policy";
import type { ReportRoute } from "@avazal/schema/ambient/triggers/trigger";
import { LEVEL_LABEL } from "@/triggers/sensitivity";
import type { TriggerValues } from "@/triggers/trigger-draft";
import { type RouteNames, routeLabel } from "@/triggers/trigger-routes";
import { type WhenNames, whenLabel } from "@/triggers/when-labels";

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

const sensitivityLabel = ({ sensitivity, when }: TriggerValues) =>
  when.fitsPrompt || sensitivity !== DEFAULT_SENSITIVITY
    ? LEVEL_LABEL[sensitivity]
    : null;

export interface ChipNames {
  readonly routes: RouteNames;
  readonly when: WhenNames;
}

export const resolvedLabel = (
  values: TriggerValues,
  names: ChipNames,
  agent?: string
) =>
  [
    values.when.sources.length === 0
      ? null
      : whenLabel(values.when, names.when),
    routesLabel(values.routes, names.routes),
    sensitivityLabel(values),
    agent,
  ]
    .filter((label) => label !== null && label !== undefined)
    .join(" · ");
