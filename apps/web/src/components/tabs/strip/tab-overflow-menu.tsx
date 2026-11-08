import { Badge } from "@avazal/ui/components/badge/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_FIELD, MENU_HINT, MENU_MARK } from "@avazal/ui/lib/popup";
import { useState } from "react";
import { TabMenuRow } from "@/components/tabs/menu/tab-menu-row";
import { FindGlyph } from "@/components/tabs/tab-icons";
import { TAB_OVERFLOW } from "@/components/tabs/tab-styles";
import { useTabView } from "@/components/tabs/tab-view";
import { TAB_GROUPS, tabGroup } from "@/tabs/bar/tab-group";
import { setTabMenuOpen, useTabMenuOpen } from "@/tabs/bar/tab-menu";
import { useOpenTab } from "@/tabs/navigation/use-open-tab";
import { useReopenTab } from "@/tabs/navigation/use-reopen-tab";
import type { TabActions } from "@/tabs/navigation/use-tab-actions";
import { hasClosed } from "@/tabs/store/closed-tabs";
import type { OpenTab } from "@/tabs/store/tab-schema";

const PASS_THROUGH = new Set(["ArrowDown", "ArrowUp", "Escape", "Tab"]);

export function TabOverflowMenu({
  actions,
  activeId,
  hidden,
  hiddenUnread,
  tabs,
}: {
  readonly actions: TabActions;
  readonly activeId: string | null;
  readonly hidden: number;
  readonly hiddenUnread: boolean;
  readonly tabs: readonly OpenTab[];
}) {
  const openTab = useOpenTab();
  const reopen = useReopenTab();
  const viewOf = useTabView();
  const open = useTabMenuOpen();
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const shown = tabs
    .map((tab) => ({ tab, view: viewOf(tab) }))
    .filter(({ view }) => view.title.toLowerCase().includes(needle));
  const openFirst = () => {
    const first = shown.at(0);
    if (first !== undefined) {
      openTab(first.tab);
      setTabMenuOpen(false);
    }
  };
  return (
    <DropdownMenu
      onOpenChange={(next) => {
        setTabMenuOpen(next);
        setQuery("");
      }}
      open={open}
    >
      <DropdownMenuTrigger
        aria-label={`All tabs, ${hidden} hidden`}
        className={TAB_OVERFLOW}
        data-design="tab-overflow"
      >
        +{hidden}
        {hiddenUnread ? <Badge variant="dot" /> : null}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-80"
        data-design="tab-overflow-menu"
      >
        <label className={MENU_FIELD}>
          <FindGlyph />
          <input
            aria-label="Find a tab"
            className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-ink-subtle"
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                openFirst();
              }
              if (!PASS_THROUGH.has(event.key)) {
                event.stopPropagation();
              }
            }}
            placeholder="Find a tab"
            value={query}
          />
          <span className={MENU_HINT}>{tabs.length} open</span>
        </label>
        {TAB_GROUPS.map((group) => {
          const rows = shown.filter(({ tab }) => tabGroup(tab) === group);
          return rows.length === 0 ? null : (
            <DropdownMenuGroup key={group}>
              <DropdownMenuLabel>{group}</DropdownMenuLabel>
              {rows.map(({ tab, view }) => (
                <TabMenuRow
                  active={tab.id === activeId}
                  key={tab.id}
                  onClose={() => actions.close(tab.id)}
                  onOpen={() => openTab(tab)}
                  view={view}
                />
              ))}
            </DropdownMenuGroup>
          );
        })}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={tabs.length < 2}
          onClick={() => actions.closeOthers(activeId)}
        >
          <span className={MENU_MARK} />
          Close other tabs
          <DropdownMenuShortcut>⌥⌘W</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={actions.closeAll}>
          <span className={MENU_MARK} />
          Close all tabs
        </DropdownMenuItem>
        <DropdownMenuItem disabled={!hasClosed()} onClick={reopen}>
          <span className={MENU_MARK} />
          Reopen closed tab
          <DropdownMenuShortcut>⇧⌘T</DropdownMenuShortcut>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
