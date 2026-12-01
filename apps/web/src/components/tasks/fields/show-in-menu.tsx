import type { ShowIn } from "@avazal/schema/tasks/todo-fields";
import { CHOICE_CONTROL } from "@avazal/ui/components/inputs/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import { CheckIcon } from "@phosphor-icons/react";
import { PICK_ROW, RowText } from "@/components/tasks/fields/field-form-row";
import { useTasks } from "@/components/tasks/tasks-context";
import {
  showInLabel,
  showsIn,
  showTabs,
  toggleShowIn,
} from "@/tasks/fields/todo-fields";

export function ShowInMenu({
  onChange,
  showIn,
}: {
  readonly onChange: (showIn: ShowIn) => void;
  readonly showIn: ShowIn;
}) {
  const { tab, tabs } = useTasks("tab", "tabs");
  const views = showTabs(tabs);
  const box = (on: boolean) => (
    <span
      className={cn(CHOICE_CONTROL, "rounded-tile")}
      data-checked={on ? "" : undefined}
    >
      {on ? <CheckIcon className="size-2.5 text-panel" weight="bold" /> : null}
    </span>
  );
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger className={PICK_ROW} data-design="field-show-in">
        <RowText caret label="Show in" value={showInLabel(showIn, views)} />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="w-60"
        data-design="field-show-in-menu"
      >
        <DropdownMenuItem closeOnClick={false} onClick={() => onChange("all")}>
          {box(showIn === "all")}
          All views
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {views.map((view) => (
          <DropdownMenuItem
            closeOnClick={false}
            key={view.id}
            onClick={() => onChange(toggleShowIn(showIn, view.id, views))}
          >
            {box(showsIn(showIn, view.id))}
            <span className="truncate">{view.label}</span>
            {view.id === tab.id ? (
              <span className="ml-auto text-ink-subtle text-xs">This view</span>
            ) : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
