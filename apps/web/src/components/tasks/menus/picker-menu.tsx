import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { PickerSearch } from "@avazal/ui/components/table-toolbar/picker-search";
import { toggle } from "@avazal/ui/lib/state/toggle";
import { type ReactNode, useState } from "react";

export interface PickerOption {
  readonly id: string;
  readonly label: ReactNode;
  readonly text: string;
}

export const toggled = (
  selected: readonly string[],
  id: string,
  multi: boolean
) => {
  if (!multi) {
    return selected.includes(id) ? [] : [id];
  }
  return toggle(selected, id);
};

export function PickerMenu({
  cell,
  children,
  defaultOpen,
  design,
  lane,
  multi,
  onChange,
  options,
  search,
  selected,
}: {
  readonly cell?: string;
  readonly children: ReactNode;
  readonly defaultOpen?: boolean;
  readonly design: string | undefined;
  readonly lane: string;
  readonly multi: boolean;
  readonly onChange: (ids: readonly string[]) => void;
  readonly options: readonly PickerOption[];
  readonly search?: string;
  readonly selected: readonly string[];
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(defaultOpen ?? false);
  const needle = query.trim().toLowerCase();
  const shown = options.filter((option) =>
    option.text.toLowerCase().includes(needle)
  );
  const [first] = shown;
  const selection = new Set(selected);
  const pickFirst = () => {
    if (first === undefined) {
      return;
    }
    onChange(toggled(selected, first.id, multi));
    setQuery("");
    if (!multi) {
      setOpen(false);
    }
  };
  return (
    <DropdownMenu
      modal={false}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setQuery("");
        }
      }}
      open={open}
    >
      <DropdownMenuTrigger
        className={lane}
        data-cell={cell}
        data-design={design}
      >
        {children}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="max-h-80 w-60 overflow-y-auto"
        sideOffset={4}
      >
        {search === undefined ? null : (
          <PickerSearch
            label={search}
            onChange={setQuery}
            onSubmit={pickFirst}
            value={query}
          />
        )}
        {shown.length === 0 ? (
          <DropdownMenuItem disabled>
            {options.length === 0 ? "No options" : "No results"}
          </DropdownMenuItem>
        ) : null}
        {shown.map((option) => (
          <DropdownMenuCheckboxItem
            checked={selection.has(option.id)}
            closeOnClick={!multi}
            key={option.id}
            onCheckedChange={() =>
              onChange(toggled(selected, option.id, multi))
            }
            title={option.text}
          >
            {option.label}
          </DropdownMenuCheckboxItem>
        ))}
        {options.some((option) => selection.has(option.id)) ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-ink-muted"
              onClick={() => onChange([])}
            >
              Clear
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
