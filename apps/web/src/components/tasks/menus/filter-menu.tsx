import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { useShortcutClick } from "@avazal/ui/hooks/keyboard/use-shortcut-click";
import type { ReactNode } from "react";
import { FilterFields } from "@/components/tasks/menus/filter-fields";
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
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        aria-keyshortcuts={shortcut?.toUpperCase()}
        aria-label={label}
        className={className}
        data-design="todo-filter"
        ref={ref}
      >
        {children}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-58">
        <FilterFields onPick={(filter) => edit(addFilter(filter))} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
