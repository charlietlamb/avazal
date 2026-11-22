import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { PickerSearch } from "@avazal/ui/components/table-toolbar/picker-search";
import { MENU_LABEL, MENU_NOTE } from "@avazal/ui/lib/popup";
import { type ReactElement, useState } from "react";
import { fieldTypeIcon } from "@/components/tasks/cells/field-icon";
import {
  LIST_FIELD_TYPES,
  type ListFieldType,
} from "@/tasks/fields/list-field-types";

export function FieldTypeMenu({
  onPick,
  trigger,
}: {
  readonly onPick: (type: ListFieldType) => void;
  readonly trigger: ReactElement;
}) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const shown = LIST_FIELD_TYPES.filter((type) =>
    type.label.toLowerCase().includes(needle)
  );
  return (
    <DropdownMenu modal={false} onOpenChange={() => setQuery("")}>
      <DropdownMenuTrigger render={trigger} />
      <DropdownMenuContent
        align="start"
        className="max-h-96 w-88 overflow-y-auto"
        data-design="field-type-menu"
      >
        <PickerSearch
          label="Search field types"
          onChange={setQuery}
          value={query}
        />
        {needle === "" ? (
          <div className={MENU_LABEL}>All field types</div>
        ) : null}
        {shown.length === 0 ? (
          <p className={MENU_NOTE}>No field type matches “{query.trim()}”</p>
        ) : (
          <div className="grid grid-cols-2 gap-x-1">
            {shown.map((type) => {
              const Icon = fieldTypeIcon(type);
              return (
                <DropdownMenuItem key={type.id} onClick={() => onPick(type)}>
                  <Icon aria-hidden />
                  <span className="truncate">{type.label}</span>
                </DropdownMenuItem>
              );
            })}
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
