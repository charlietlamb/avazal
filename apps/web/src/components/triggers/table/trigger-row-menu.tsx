import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import {
  MenuPencilGlyph,
  MoreGlyph,
} from "@avazal/ui/components/table-toolbar/sheet-icons";
import {
  MENU_ICON,
  TOOL,
} from "@avazal/ui/lib/styles/table-toolbar/tool-class";
import { cn } from "@avazal/ui/lib/utils";
import { TrashIcon } from "@phosphor-icons/react";
import { useNavigate } from "@tanstack/react-router";

export function TriggerRowMenu({
  onRemove,
  trigger,
}: {
  readonly onRemove: () => void;
  readonly trigger: Trigger;
}) {
  const navigate = useNavigate();
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        aria-label={`${trigger.name} actions`}
        className={cn(TOOL, "size-6")}
      >
        <MoreGlyph />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        <DropdownMenuItem
          onClick={() =>
            navigate({
              params: { triggerId: trigger.id },
              to: "/settings/triggers/$triggerId",
            })
          }
        >
          <span className={MENU_ICON}>
            <MenuPencilGlyph />
          </span>
          Edit
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onRemove}>
          <span className={MENU_ICON}>
            <TrashIcon className="size-3.5" />
          </span>
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
