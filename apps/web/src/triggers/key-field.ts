import type { FilterKey } from "@avazal/schema/filters/matches-filter";
import {
  type FilterField,
  matchesQuery,
} from "@avazal/ui/lib/table-toolbar/filter-field";
import type { Icon } from "@phosphor-icons/react";
import { createElement } from "react";

export const keyField = (
  id: string,
  label: string,
  icon: Icon,
  keys: readonly FilterKey[]
): FilterField => {
  const options = [...new Map(keys.map((key) => [key.id, key])).values()];
  return {
    icon: createElement(icon),
    id,
    label,
    ops: ["Is", "IsNot"],
    valueLabel: (value) =>
      options.find((option) => option.id === value)?.label ?? value,
    values: (query) =>
      options.filter((option) => matchesQuery(query)(option.label)),
  };
};
