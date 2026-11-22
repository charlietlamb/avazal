import { Kbd } from "@avazal/ui/components/kbd";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { useShortcutClick } from "@avazal/ui/hooks/keyboard/use-shortcut-click";
import { type ReactNode, useRef, useState } from "react";
import { FilterFields } from "@/components/tasks/menus/filter-fields";
import { PickerSearch } from "@/components/tasks/menus/picker-search";
import { useTasks } from "@/components/tasks/tasks-context";
import { addFilter } from "@/tasks/views/view-edits";

export function FilterMenu({
  children,
  className,
  label,
  shortcut,
}: {
  readonly children: ReactNode;
  readonly className: string;
  readonly label?: string;
  readonly shortcut?: string;
}) {
  const { edit } = useTasks();
  const ref = useShortcutClick<HTMLButtonElement>(shortcut, {});
  const [query, setQuery] = useState("");
  const field = useRef<HTMLInputElement>(null);
  return (
    <DropdownMenu
      modal={false}
      onOpenChange={(open) => {
        setQuery("");
        if (open) {
          requestAnimationFrame(() => field.current?.focus());
        }
      }}
    >
      <DropdownMenuTrigger
        aria-keyshortcuts={shortcut?.toUpperCase()}
        aria-label={label}
        className={className}
        data-design="todo-filter"
        ref={ref}
      >
        {children}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="max-h-96 w-58"
        data-design="todo-filter-menu"
      >
        <PickerSearch
          inputRef={field}
          label="Filter…"
          onChange={setQuery}
          value={query}
        >
          <Kbd aria-hidden>F</Kbd>
        </PickerSearch>
        <FilterFields
          onPick={(filter) => edit(addFilter(filter))}
          query={query}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
