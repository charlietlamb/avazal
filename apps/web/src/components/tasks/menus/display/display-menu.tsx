import type { TaskField } from "@avazal/schema/tasks/tasks";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@avazal/ui/components/overlays/popover";
import { DisplayGlyph } from "@avazal/ui/components/table-toolbar/sheet-icons";
import { useShortcutClick } from "@avazal/ui/hooks/keyboard/use-shortcut-click";
import { MENU_SEPARATOR } from "@avazal/ui/lib/popup";
import { toolPill } from "@avazal/ui/lib/styles/table-toolbar/tool-class";
import { useRef, useState } from "react";
import { DisplayGrouping } from "@/components/tasks/menus/display/display-grouping";
import { DisplayLayout } from "@/components/tasks/menus/display/display-layout";
import { DisplayOrdering } from "@/components/tasks/menus/display/display-ordering";
import { DisplayProperties } from "@/components/tasks/menus/display/display-properties";
import { useTasks } from "@/components/tasks/tasks-context";

export function DisplayMenu({
  dropped,
  fields,
}: {
  readonly dropped: readonly TaskField[];
  readonly fields: readonly TaskField[];
}) {
  const { view } = useTasks("view");
  const ref = useShortcutClick<HTMLButtonElement>("shift+d", {});
  const popup = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <Popover onOpenChange={setOpen} open={open}>
      <PopoverTrigger
        aria-keyshortcuts="Shift+D"
        className={toolPill(view.groupBy !== null || view.sorts.length > 0)}
        data-design="todo-display"
        ref={ref}
      >
        <DisplayGlyph />
        Display
      </PopoverTrigger>
      <PopoverContent
        className="w-72 p-1"
        data-design="todo-display-menu"
        initialFocus={popup}
        ref={popup}
      >
        <DisplayLayout />
        <DisplayGrouping />
        <DisplayOrdering />
        <div className={MENU_SEPARATOR} />
        <DisplayProperties
          anchor={() => ref.current}
          dropped={dropped}
          fields={fields}
          onAddField={() => setOpen(false)}
        />
      </PopoverContent>
    </Popover>
  );
}
