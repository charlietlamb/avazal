import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import { SectionCaretGlyph } from "@/components/tasks/table/sheet-icons";
import {
  VIEW_TAB,
  ViewTabCount,
} from "@/components/tasks/views/view-tab-button";
import type { ViewTab } from "@/tasks/views/list-views";

export function ViewTabsMoreFace() {
  return (
    <>
      More
      <SectionCaretGlyph className="text-ink-muted" />
    </>
  );
}

export function ViewTabsMore({
  counts,
  onChange,
  tabs,
}: {
  readonly counts: ReadonlyMap<string, number> | null;
  readonly onChange: (tabId: string) => void;
  readonly tabs: readonly ViewTab[];
}) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        className={cn(VIEW_TAB, "text-ink-muted data-popup-open:bg-chip")}
        data-design="todo-view-more"
      >
        <ViewTabsMoreFace />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        {tabs.map((tab) => (
          <DropdownMenuItem key={tab.id} onClick={() => onChange(tab.id)}>
            <span className="min-w-0 flex-1 truncate">{tab.label}</span>
            <ViewTabCount count={counts?.get(tab.id) ?? null} />
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
