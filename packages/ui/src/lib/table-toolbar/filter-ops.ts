import { toggle } from "@avazal/ui/lib/state/toggle";
import type { FilterField } from "@avazal/ui/lib/table-toolbar/filter-field";
import type {
  FilterOp,
  FilterOpTag,
} from "@avazal/ui/lib/table-toolbar/filter-op";

export interface FilterChoice {
  readonly label: string;
  readonly op: FilterOp;
}

export const OPERATOR_LABEL: Readonly<Record<FilterOpTag, string>> = {
  Is: "is",
  IsNot: "is not",
  Contains: "contains",
  Empty: "is empty",
  NotEmpty: "is not empty",
  Before: "is before",
  After: "is after",
};

const valuesOf = (op: FilterOp) =>
  op._tag === "Is" || op._tag === "IsNot" ? op.values : [];

export const withOperator = (
  op: FilterOp,
  tag: FilterOpTag,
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

export const toggleValue = (
  op: FilterOp,
  value: string,
  aliases: readonly string[] = []
): FilterOp => {
  const values = valuesOf(op);
  const excluded = new Set(aliases);
  return {
    _tag: op._tag === "IsNot" ? "IsNot" : "Is",
    values: toggle(
      values.filter((id) => !excluded.has(id)),
      value
    ),
  };
};

const boundChoice = (tag: FilterOpTag, today: string): FilterChoice | null => {
  switch (tag) {
    case "Before":
    case "After":
      return {
        label: `${OPERATOR_LABEL[tag]} today`,
        op: { _tag: tag, date: today },
      };
    case "Empty":
    case "NotEmpty":
      return { label: OPERATOR_LABEL[tag], op: { _tag: tag } };
    default:
      return null;
  }
};

export const boundChoices = (
  field: FilterField,
  today: string
): readonly FilterChoice[] =>
  field.ops.flatMap((tag) => {
    const choice = boundChoice(tag, today);
    return choice === null ? [] : [choice];
  });
