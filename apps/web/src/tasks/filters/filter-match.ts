import type { FilterOp } from "@avazal/schema/tasks/tasks";
import type { FieldKey } from "@/tasks/filters/field-keys";

export const matchesFilter = (
  op: FilterOp,
  keys: readonly FieldKey[]
): boolean => {
  switch (op._tag) {
    case "Is":
      return keys.some((key) => op.values.includes(key.id));
    case "IsNot":
      return !keys.some((key) => op.values.includes(key.id));
    case "Contains": {
      const needle = op.text.toLowerCase();
      return keys.some((key) => key.label.toLowerCase().includes(needle));
    }
    case "Empty":
      return keys.length === 0;
    case "NotEmpty":
      return keys.length > 0;
    case "Before":
      return keys.some((key) => key.id < op.date);
    case "After":
      return keys.some((key) => key.id > op.date);
    default:
      return true;
  }
};
