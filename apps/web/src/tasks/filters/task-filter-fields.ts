import type { FilterOpTag } from "@avazal/schema/filters/filter";
import type { TaskField, TaskSource } from "@avazal/schema/tasks/tasks";
import {
  type FilterDates,
  type FilterField,
  matchesQuery,
} from "@avazal/ui/lib/table-toolbar/filter-field";
import { createElement } from "react";
import { FieldIcon } from "@/components/tasks/cells/field-icon";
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
      return VALUE_OPERATORS;
    case "Date":
      return ["Before", "After", "Empty", "NotEmpty"];
    default:
      return ["Contains", "Empty", "NotEmpty"];
  }
};

const optionLabel = (field: TaskField, value: string) =>
  field.type._tag === "Choice"
    ? field.type.options.find((option) => option.id === value)?.label
    : undefined;

export const taskFilterField = (
  field: TaskField,
  source: TaskSource,
  nameOf: NameOf
): FilterField => {
  const options = () => valueOptions(field, source, nameOf);
  return {
    hidden: field.role === "title" || field.role === "done",
    icon: createElement(FieldIcon, { field }),
    id: field.id,
    label: field.name,
    ops: operatorsFor(field),
    valueLabel: (id) =>
      options().find((option) => option.id === id)?.label ??
      optionLabel(field, id) ??
      id,
    values: (query) => {
      const matches = matchesQuery(query);
      return options().filter((option) => matches(option.label));
    },
  };
};

export const taskFilterFields = (source: TaskSource, nameOf: NameOf) =>
  source.fields.map((field) => taskFilterField(field, source, nameOf));

export const taskDates = (today: string): FilterDates => ({
  label: (iso) => formatTaskDate(iso, today),
  shift: addDays,
  today,
});
