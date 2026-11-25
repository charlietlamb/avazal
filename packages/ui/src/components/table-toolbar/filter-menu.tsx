import { Kbd } from "@avazal/ui/components/kbd";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { FilterFields } from "@avazal/ui/components/table-toolbar/filter-fields";
import { PickerSearch } from "@avazal/ui/components/table-toolbar/picker-search";
import { useShortcutClick } from "@avazal/ui/hooks/keyboard/use-shortcut-click";
import { addFilter } from "@avazal/ui/lib/table-toolbar/filter-list";
import {
  useDesign,
  useTableToolbar,
} from "@avazal/ui/lib/table-toolbar/table-toolbar-context";
import { type ReactNode, useRef, useState } from "react";

export function FilterMenu({
  align = "end",
  children,
  className,
  shortcut,
}: {
  readonly align?: "end" | "start";
  readonly children: ReactNode;
  readonly className: string;
  readonly shortcut?: string;
}) {
  const { actions, state } = useTableToolbar();
  const trigger = useDesign("filter");
  const menu = useDesign("filter-menu");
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
        className={className}
        data-design={trigger}
        ref={ref}
      >
        {children}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={align}
        className="max-h-96 w-58"
        data-design={menu}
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
          onPick={(filter) =>
            actions.setFilters(addFilter(state.filters, filter))
          }
          query={query}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
