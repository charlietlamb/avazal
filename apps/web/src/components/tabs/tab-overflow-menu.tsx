import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { MENU_ITEM } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { ChevronIcon, CloseIcon } from "@/components/mail/nav-icons";
import { TAB_MARK } from "@/components/tabs/tab-styles";
import { useTabView } from "@/components/tabs/tab-view";
import { setTabMenuOpen, useTabMenuOpen } from "@/tabs/tab-menu";
import type { OpenTab } from "@/tabs/tab-model";
import { useOpenTab } from "@/tabs/use-open-tab";
import type { TabActions } from "@/tabs/use-tab-actions";

export function TabOverflowMenu({
  actions,
  activeId,
  tabs,
}: {
  readonly actions: TabActions;
  readonly activeId: string | null;
  readonly tabs: readonly OpenTab[];
}) {
  const openTab = useOpenTab();
  const viewOf = useTabView();
  const open = useTabMenuOpen();
  return (
    <DropdownMenu onOpenChange={setTabMenuOpen} open={open}>
      <DropdownMenuTrigger
        aria-label="All tabs"
        className="flex size-7 shrink-0 items-center justify-center rounded-sm text-icon outline-none hover:bg-selected hover:text-ink-secondary focus-visible:ring-2 focus-visible:ring-ring/30 data-popup-open:bg-selected data-popup-open:text-ink-secondary"
        data-design="tab-overflow"
      >
        <ChevronIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-60"
        data-design="tab-overflow-menu"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel>{tabs.length} open tabs</DropdownMenuLabel>
          {tabs.map((tab) => {
            const view = viewOf(tab);
            return (
              <DropdownMenuItem
                className={cn(
                  MENU_ITEM,
                  "group/item",
                  tab.id === activeId && "text-ink"
                )}
                key={tab.id}
                onClick={() => openTab(tab)}
              >
                <span className={TAB_MARK}>{view.mark}</span>
                <span className="flex-1 truncate" dir="auto">
                  {view.title}
                </span>
                <button
                  aria-label={`Close ${view.title}`}
                  className="relative hidden size-2.5 shrink-0 items-center justify-center text-ink-faint after:absolute after:-inset-1 hover:text-ink-muted group-data-highlighted/item:flex"
                  onClick={(event) => {
                    event.stopPropagation();
                    actions.close(tab.id);
                  }}
                  type="button"
                >
                  <CloseIcon className="size-2.5" />
                </button>
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={actions.closeOthers}>
          Close other tabs
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
