import type { TaskField, TaskFilter } from "@avazal/schema/tasks/tasks";
import { DropdownMenuSeparator } from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_NOTE } from "@avazal/ui/lib/popup";
import { FieldIcon } from "@/components/tasks/cells/field-icon";
import { FilterField } from "@/components/tasks/menus/filter-field";
import { ValueItems } from "@/components/tasks/menus/value-items";
import { useTasks } from "@/components/tasks/tasks-context";
import { FIELD_ICON } from "@/components/tasks/tool-class";
import { hasValues, valueOptions } from "@/tasks/filters/filter-choices";

const isFilterable = (field: TaskField) =>
  field.role !== "title" && field.role !== "done";

export function FilterFields({
  onPick,
  query = "",
}: {
  readonly onPick: (filter: TaskFilter) => void;
  readonly query?: string;
}) {
  const { nameOf, source } = useTasks();
  const needle = query.trim().toLowerCase();
  const matches = (text: string) => text.toLowerCase().includes(needle);
  const fields = source.fields.filter(isFilterable);
  const named = fields.filter((field) => matches(field.name));
  const values =
    needle === ""
      ? []
      : fields.filter(hasValues).flatMap((field) => {
          const options = valueOptions(field, source, nameOf).filter((option) =>
            matches(option.label)
          );
          return options.length === 0 ? [] : [{ field, options }];
        });
  if (named.length === 0 && values.length === 0) {
    return <p className={MENU_NOTE}>No matching fields or values</p>;
  }
  return (
    <>
      {named.map((field) => (
        <FilterField field={field} key={field.id} onPick={onPick} />
      ))}
      {named.length > 0 && values.length > 0 ? <DropdownMenuSeparator /> : null}
      {values.map(({ field, options }) => (
        <ValueItems
          field={field}
          key={field.id}
          lead={
            <span className="flex shrink-0 items-center gap-2 text-ink-faint">
              <span className={FIELD_ICON}>
                <FieldIcon field={field} />
              </span>
              {field.name}
            </span>
          }
          onPick={onPick}
          options={options}
        />
      ))}
    </>
  );
}
