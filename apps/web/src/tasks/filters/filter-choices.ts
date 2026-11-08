import {
  FilterOp,
  type TaskField,
  type TaskFilter,
  type TaskSource,
  VIEWER,
} from "@avazal/schema/tasks/tasks";
import { Schema } from "effect";
import { formatTaskDate } from "@/tasks/cells/task-date";
import {
  compareKeys,
  type FieldKey,
  keysOf,
  type NameOf,
} from "@/tasks/filters/field-keys";

const sameOp = Schema.equivalence(FilterOp);

export interface FilterChoice {
  readonly label: string;
  readonly op: FilterOp;
}

const VALUE_KINDS: ReadonlySet<TaskField["type"]["_tag"]> = new Set([
  "Choice",
  "Person",
  "Checkbox",
]);

const EMPTINESS: readonly FilterChoice[] = [
  { label: "is empty", op: { _tag: "Empty" } },
  { label: "is not empty", op: { _tag: "NotEmpty" } },
];

const ME: FilterChoice = { label: "me", op: { _tag: "Is", values: [VIEWER] } };

const valueChoices = (
  field: TaskField,
  source: TaskSource,
  nameOf: NameOf
): readonly FilterChoice[] => {
  const seen = new Map<string, FieldKey>();
  for (const task of source.tasks) {
    for (const key of keysOf(task.values[field.id], field, nameOf)) {
      seen.set(key.id, key);
    }
  }
  return [...seen.values()].toSorted(compareKeys).map((key) => ({
    label: key.label,
    op: { _tag: "Is", values: [key.id] },
  }));
};

export const filterChoices = (
  field: TaskField,
  source: TaskSource,
  today: string,
  nameOf: NameOf
): readonly FilterChoice[] => {
  if (VALUE_KINDS.has(field.type._tag)) {
    const values = valueChoices(field, source, nameOf);
    if (field.type._tag === "Checkbox") {
      return values;
    }
    return field.type._tag === "Person"
      ? [ME, ...values, ...EMPTINESS]
      : [...values, ...EMPTINESS];
  }
  if (field.type._tag === "Date") {
    return [
      { label: "is before today", op: { _tag: "Before", date: today } },
      { label: "is after today", op: { _tag: "After", date: today } },
      ...EMPTINESS,
    ];
  }
  return EMPTINESS;
};

const optionLabel = (field: TaskField, value: string) =>
  field.type._tag === "Choice"
    ? field.type.options.find((option) => option.id === value)?.label
    : undefined;

export const describeFilter = (
  filter: TaskFilter,
  field: TaskField,
  source: TaskSource,
  today: string,
  nameOf: NameOf
) => {
  const choices = filterChoices(field, source, today, nameOf);
  const { op } = filter;
  if (op._tag === "Is" || op._tag === "IsNot") {
    const labels = op.values.map(
      (value) =>
        choices.find(
          (choice) => choice.op._tag === "Is" && choice.op.values[0] === value
        )?.label ??
        optionLabel(field, value) ??
        value
    );
    return `${op._tag === "Is" ? "is" : "is not"} ${labels.join(", ")}`;
  }
  const match = choices.find((choice) => sameOp(choice.op, op));
  if (match !== undefined) {
    return match.label;
  }
  switch (op._tag) {
    case "Contains":
      return `contains “${op.text}”`;
    case "Before":
      return `is before ${formatTaskDate(op.date, today)}`;
    case "After":
      return `is after ${formatTaskDate(op.date, today)}`;
    default:
      return "is filtered";
  }
};
