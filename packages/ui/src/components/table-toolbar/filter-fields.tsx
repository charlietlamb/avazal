import type { Filter } from "@avazal/schema/filters/filter";
import { DropdownMenuSeparator } from "@avazal/ui/components/overlays/dropdown-menu";
import { FilterFieldItem } from "@avazal/ui/components/table-toolbar/filter-field-item";
import { ValueItems } from "@avazal/ui/components/table-toolbar/value-items";
import { MENU_NOTE } from "@avazal/ui/lib/popup";
import { FIELD_ICON } from "@avazal/ui/lib/styles/table-toolbar/tool-class";
import {
  matchesQuery,
  takesValues,
} from "@avazal/ui/lib/table-toolbar/filter-field";
import { useTableToolbar } from "@avazal/ui/lib/table-toolbar/table-toolbar-context";

export function FilterFields({
  onPick,
  query = "",
}: {
  readonly onPick: (filter: Filter) => void;
  readonly query?: string;
}) {
  const fields = useTableToolbar().meta.fields.filter((field) => !field.hidden);
  const matches = matchesQuery(query);
  const named = fields.filter((field) => matches(field.label));
  const values =
    query.trim() === ""
      ? []
      : fields.filter(takesValues).flatMap((field) => {
          const options = field.values(query);
          return options.length === 0 ? [] : [{ field, options }];
        });
  if (named.length === 0 && values.length === 0) {
    return <p className={MENU_NOTE}>No matching fields or values</p>;
  }
  return (
    <>
      {named.map((field) => (
        <FilterFieldItem field={field} key={field.id} onPick={onPick} />
      ))}
      {named.length > 0 && values.length > 0 ? <DropdownMenuSeparator /> : null}
      {values.map(({ field, options }) => (
        <ValueItems
          field={field}
          key={field.id}
          lead={
            <span className="flex shrink-0 items-center gap-2 text-ink-faint">
              <span className={FIELD_ICON}>{field.icon}</span>
              {field.label}
            </span>
          }
          onPick={onPick}
          options={options}
        />
      ))}
    </>
  );
}
