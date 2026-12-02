import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { PickerSearch } from "@avazal/ui/components/table-toolbar/picker-search";
import { MENU_LABEL, MENU_NOTE } from "@avazal/ui/lib/popup";
import type { Icon } from "@phosphor-icons/react";
import { type ReactElement, useRef, useState } from "react";
import { DisabledHint } from "@/components/tasks/fields/disabled-hint";

interface FieldTypeOption {
  readonly id: string;
  readonly label: string;
}

export function FieldTypeMenu<T extends FieldTypeOption>({
  iconOf,
  onPick,
  trigger,
  types,
  unavailable = () => null,
}: {
  readonly iconOf: (type: T) => Icon;
  readonly onPick: (type: T, trigger: HTMLElement | null) => void;
  readonly trigger: ReactElement;
  readonly types: readonly T[];
  readonly unavailable?: (type: T) => string | null;
}) {
  const anchor = useRef<HTMLButtonElement>(null);
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const shown = types.filter((type) =>
    `${type.id} ${type.label}`.toLowerCase().includes(needle)
  );
  return (
    <DropdownMenu modal={false} onOpenChange={() => setQuery("")}>
      <DropdownMenuTrigger ref={anchor} render={trigger} />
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
              const Icon = iconOf(type);
              const reason = unavailable(type);
              return (
                <DisabledHint key={type.id} reason={reason}>
                  <DropdownMenuItem
                    disabled={reason !== null}
                    onClick={() => onPick(type, anchor.current)}
                  >
                    <Icon aria-hidden />
                    <span className="truncate">{type.label}</span>
                  </DropdownMenuItem>
                </DisabledHint>
              );
            })}
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
