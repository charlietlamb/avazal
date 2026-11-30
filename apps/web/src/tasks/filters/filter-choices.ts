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
  nameOf: NameOf,
  me: string | null = null,
  selected: readonly string[] = []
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
  if (field.type._tag !== "Person") {
    return values;
  }
  if (me === null) {
    return [ME, ...values];
  }
  const self = values.find((value) => value.id === me);
  return [
    {
      ...self,
      ...(selected.includes(me) ? { aliases: [VIEWER] } : {}),
      id: selected.includes(me) ? me : VIEWER,
      label: `${nameOf(me)} (me)`,
    },
    ...values.filter((value) => value.id !== me),
  ];
};
