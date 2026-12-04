import type { Filter, FilterOpTag } from "@avazal/contracts/filters/filter";
import {
  type TaskField,
  type TaskSource,
  VIEWER,
} from "@avazal/schema/tasks/tasks";
import {
  type FilterDates,
  type FilterField,
  matchesQuery,
} from "@avazal/ui/lib/table-toolbar/filter-field";
import { createElement } from "react";
import { FieldIcon } from "@/components/tasks/cells/field-icon";
import { agentFilterFields } from "@/tasks/agents/agent-filter";
import { addDays, formatTaskDate } from "@/tasks/cells/task-date";
import type { NameOf } from "@/tasks/filters/field-keys";
import { valueOptions } from "@/tasks/filters/filter-choices";

const VALUE_OPERATORS: readonly FilterOpTag[] = [
  "Is",
  "IsNot",
  "Empty",
  "NotEmpty",
];

export const operatorsFor = (field: TaskField): readonly FilterOpTag[] => {
  switch (field.type._tag) {
    case "Checkbox":
      return ["Is", "IsNot"];
    case "Choice":
    case "Person":
    case "Agent":
      return VALUE_OPERATORS;
    case "Date":
      return ["Before", "After", "Empty", "NotEmpty"];
    case "Text":
    case "Number":
    case "Rating":
    case "Vote":
    case "Link":
    case "Contact":
    case "Ref":
    case "Unknown":
      return ["Contains", "Empty", "NotEmpty"];
    default:
      return field.type satisfies never;
  }
};

const optionLabel = (field: TaskField, value: string) =>
  field.type._tag === "Choice"
    ? field.type.options.find((option) => option.id === value)?.label
    : undefined;

export const taskFilterField = (
  field: TaskField,
  source: TaskSource,
  nameOf: NameOf,
  me: string | null = null,
  selected: readonly string[] = []
): FilterField => {
  const options = () => valueOptions(field, source, nameOf, me, selected);
  return {
    hidden: field.role === "title" || field.role === "done",
    icon: createElement(FieldIcon, { field }),
    id: field.id,
    label: field.name,
    ops: operatorsFor(field),
    valueLabel: (id) => {
      if (field.type._tag === "Person") {
        return id === VIEWER ? "me" : nameOf(id);
      }
      return (
        options().find((option) => option.id === id)?.label ??
        optionLabel(field, id) ??
        id
      );
    },
    values: (query) => {
      const matches = matchesQuery(query);
      return options().filter((option) => matches(option.label));
    },
  };
};

export const taskFilterFields = (
  source: TaskSource,
  nameOf: NameOf,
  me: string | null = null,
  filters: readonly Filter[] = [],
  viewerId: string | null = null
) =>
  source.fields.flatMap((field) => {
    const op = filters.find((filter) => filter.fieldId === field.id)?.op;
    const selected = op?._tag === "Is" || op?._tag === "IsNot" ? op.values : [];
    const base = taskFilterField(field, source, nameOf, me, selected);
    return field.type._tag === "Agent"
      ? agentFilterFields(base, field, source, viewerId)
      : [base];
  });

export const taskDates = (today: string): FilterDates => ({
  label: (iso) => formatTaskDate(iso, today),
  shift: addDays,
  today,
});
