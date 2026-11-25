import {
  type TaskField,
  type TaskSource,
  VIEWER,
} from "@avazal/schema/tasks/tasks";
import type { FilterValue } from "@avazal/ui/lib/table-toolbar/filter-field";
import {
  compareKeys,
  type FieldKey,
  keysOf,
  type NameOf,
} from "@/tasks/filters/field-keys";

const ME: FilterValue = { id: VIEWER, label: "me" };

export const valueOptions = (
  field: TaskField,
  source: TaskSource,
  nameOf: NameOf
): readonly FilterValue[] => {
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
