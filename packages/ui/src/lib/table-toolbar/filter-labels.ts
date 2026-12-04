import type { Filter } from "@avazal/ui/lib/table-toolbar/filter";
import type {
  FilterDates,
  FilterField,
} from "@avazal/ui/lib/table-toolbar/filter-field";
import { OPERATOR_LABEL } from "@avazal/ui/lib/table-toolbar/filter-ops";

export const valueLabel = (
  { op }: Filter,
  field: FilterField,
  dates: FilterDates
): string | null => {
  switch (op._tag) {
    case "Is":
    case "IsNot":
      return op.values.length === 0
        ? null
        : op.values.map(field.valueLabel).join(", ");
    case "Contains":
      return op.text === "" ? null : `“${op.text}”`;
    case "Before":
    case "After":
      return op.date === dates.today ? "today" : dates.label(op.date);
    default:
      return null;
  }
};

export const describeFilter = (
  filter: Filter,
  field: FilterField,
  dates: FilterDates
) =>
  [OPERATOR_LABEL[filter.op._tag], valueLabel(filter, field, dates)]
    .filter((part) => part !== null)
    .join(" ");
