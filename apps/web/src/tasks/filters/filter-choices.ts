import {
  type FilterOp,
  type TaskField,
  type TaskFilter,
  type TaskSource,
  VIEWER,
} from "@avazal/schema/tasks/tasks";
import { formatTaskDate } from "@/tasks/cells/task-date";
import {
  compareKeys,
  type FieldKey,
  keysOf,
  type NameOf,
} from "@/tasks/filters/field-keys";
import { OPERATOR_LABEL } from "@/tasks/filters/filter-parts";

export interface ValueOption {
  readonly count?: number;
  readonly id: string;
  readonly label: string;
}

export interface FilterChoice {
  readonly count?: number;
  readonly label: string;
  readonly op: FilterOp;
}

const VALUE_KINDS: ReadonlySet<TaskField["type"]["_tag"]> = new Set([
  "Choice",
  "Person",
  "Checkbox",
]);

export const hasValues = (field: TaskField) => VALUE_KINDS.has(field.type._tag);

const EMPTINESS: readonly FilterChoice[] = [
  { label: "is empty", op: { _tag: "Empty" } },
  { label: "is not empty", op: { _tag: "NotEmpty" } },
];

const ME: ValueOption = { id: VIEWER, label: "me" };

export const valueOptions = (
  field: TaskField,
  source: TaskSource,
  nameOf: NameOf
): readonly ValueOption[] => {
  const seen = new Map<string, { count: number; key: FieldKey }>();
  for (const task of source.tasks) {
    for (const key of keysOf(task.values[field.id], field, nameOf)) {
      seen.set(key.id, { count: (seen.get(key.id)?.count ?? 0) + 1, key });
    }
  }
  const values = [...seen.values()]
    .toSorted((a, b) => compareKeys(a.key, b.key))
    .map(({ count, key }) => ({ count, id: key.id, label: key.label }));
  return field.type._tag === "Person" ? [ME, ...values] : values;
};

export const filterChoices = (
  field: TaskField,
  source: TaskSource,
  today: string,
  nameOf: NameOf
): readonly FilterChoice[] => {
  if (hasValues(field)) {
    const values = valueOptions(field, source, nameOf).map(
      ({ count, id, label }): FilterChoice => ({
        count,
        label,
        op: { _tag: "Is", values: [id] },
      })
    );
    return field.type._tag === "Checkbox" ? values : [...values, ...EMPTINESS];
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

export const valueLabel = (
  { op }: TaskFilter,
  field: TaskField,
  source: TaskSource,
  today: string,
  nameOf: NameOf
): string | null => {
  switch (op._tag) {
    case "Is":
    case "IsNot": {
      const options = valueOptions(field, source, nameOf);
      return op.values.length === 0
        ? null
        : op.values
            .map(
              (value) =>
                options.find((option) => option.id === value)?.label ??
                optionLabel(field, value) ??
                value
            )
            .join(", ");
    }
    case "Contains":
      return op.text === "" ? null : `“${op.text}”`;
    case "Before":
    case "After":
      return op.date === today ? "today" : formatTaskDate(op.date, today);
    default:
      return null;
  }
};

export const describeFilter = (
  filter: TaskFilter,
  field: TaskField,
  source: TaskSource,
  today: string,
  nameOf: NameOf
) =>
  [
    OPERATOR_LABEL[filter.op._tag],
    valueLabel(filter, field, source, today, nameOf),
  ]
    .filter((part) => part !== null)
    .join(" ");
