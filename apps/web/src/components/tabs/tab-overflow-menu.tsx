import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import {
  FLOATING_MENU,
  MENU_ITEM,
  MENU_NOTE,
  MENU_SEPARATOR,
} from "@/components/mail/floating-menu";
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
        className={cn("w-60", FLOATING_MENU)}
        data-design="tab-overflow-menu"
      >
        <DropdownMenuGroup>
          <p className={cn(MENU_NOTE, "h-6 font-medium")}>
            {tabs.length} open tabs
          </p>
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
        <DropdownMenuSeparator className={MENU_SEPARATOR} />
        <DropdownMenuItem className={MENU_ITEM} onClick={actions.closeOthers}>
          Close other tabs
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
