import type { ShowIn } from "@avazal/schema/tasks/todo-fields";
import { CheckboxMark } from "@avazal/ui/components/inputs/checkbox";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_ITEM } from "@avazal/ui/lib/popup";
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
        <DropdownMenuCheckboxItem
          checked={showIn === "all"}
          className={MENU_ITEM}
          closeOnClick={false}
          leadingIndicator={<CheckboxMark checked={showIn === "all"} />}
          onCheckedChange={() => onChange("all")}
        >
          All views
        </DropdownMenuCheckboxItem>
        <DropdownMenuSeparator />
        {views.map((view) => (
          <DropdownMenuCheckboxItem
            checked={showsIn(showIn, view.id)}
            className={MENU_ITEM}
            closeOnClick={false}
            key={view.id}
            leadingIndicator={
              <CheckboxMark checked={showsIn(showIn, view.id)} />
            }
            onCheckedChange={() =>
              onChange(toggleShowIn(showIn, view.id, views))
            }
          >
            <span className="truncate">{view.label}</span>
            {view.id === tab.id ? (
              <span className="ml-auto text-ink-subtle text-xs">This view</span>
            ) : null}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
