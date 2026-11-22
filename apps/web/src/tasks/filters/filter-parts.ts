import type {
  FilterOp,
  TaskField,
  TaskFilter,
} from "@avazal/schema/tasks/tasks";
import { toggle } from "@/tasks/views/view-edits";

export type OperatorTag = FilterOp["_tag"];

export const OPERATOR_LABEL: Readonly<Record<OperatorTag, string>> = {
  Is: "is",
  IsNot: "is not",
  Contains: "contains",
  Empty: "is empty",
  NotEmpty: "is not empty",
  Before: "is before",
  After: "is after",
};

const VALUE_OPERATORS: readonly OperatorTag[] = [
  "Is",
  "IsNot",
  "Empty",
  "NotEmpty",
];

export const operatorsFor = (field: TaskField): readonly OperatorTag[] => {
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

const valuesOf = (op: FilterOp) =>
  op._tag === "Is" || op._tag === "IsNot" ? op.values : [];

export const withOperator = (
  op: FilterOp,
  tag: OperatorTag,
  today: string
): FilterOp => {
  switch (tag) {
    case "Is":
    case "IsNot":
      return { _tag: tag, values: valuesOf(op) };
    case "Before":
    case "After":
      return {
        _tag: tag,
        date: op._tag === "Before" || op._tag === "After" ? op.date : today,
      };
    case "Contains":
      return { _tag: tag, text: op._tag === "Contains" ? op.text : "" };
    case "Empty":
      return { _tag: "Empty" };
    default:
      return { _tag: "NotEmpty" };
  }
};

export const toggleValue = (op: FilterOp, value: string): FilterOp =>
  op._tag === "IsNot"
    ? { _tag: "IsNot", values: toggle(op.values, value) }
    : { _tag: "Is", values: toggle(valuesOf(op), value) };

/* A chip still being filled in narrows nothing and isn't saved to Slack. */
export const isComplete = ({ op }: TaskFilter) =>
  !(
    ((op._tag === "Is" || op._tag === "IsNot") && op.values.length === 0) ||
    (op._tag === "Contains" && op.text.trim() === "")
  );
