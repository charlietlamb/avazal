import { observeResize } from "@avazal/ui/lib/observe-resize";
import {
  type MouseEvent,
  type ReactNode,
  type RefObject,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { recordRecentPlace } from "@/command-menu/recent-places";
import { NewTabButton } from "@/components/tabs/new-tab-button";
import { StripTab } from "@/components/tabs/strip-tab";
import { TabContextMenu } from "@/components/tabs/tab-context-menu";
import { TabOverflowMenu } from "@/components/tabs/tab-overflow-menu";
import { useTabView } from "@/components/tabs/tab-view";
import {
  shownRange,
  slotsBesideMenu,
  TAB_GAP,
  TAB_MIN_WIDTH,
  tabCapacity,
} from "@/tabs/tab-layout";
import { isBlankTab, type Section } from "@/tabs/tab-schema";
import {
  hideBlankTab,
  openBlankTab,
  setCurrentTab,
  useOpenTabs,
  useShownBlankTab,
} from "@/tabs/tab-store";
import { keepTabWindow, useTabWindowAnchor } from "@/tabs/tab-window";
import type { TabActions } from "@/tabs/use-tab-actions";

const UNMEASURED = Number.POSITIVE_INFINITY;
const CRAMPED = { minWidth: 0 } as const;
const MIN_STRIP = { minWidth: 200 } as const;

const END_RESERVE = 224;

function useStripWidth(strip: RefObject<HTMLElement | null>) {
  const [width, setWidth] = useState(UNMEASURED);
  useLayoutEffect(() => {
    const element = strip.current;
    const bar = element?.closest("header");
    if (!(element && bar)) {
      return;
    }
    const measure = () =>
      setWidth(
        bar.getBoundingClientRect().right -
          element.getBoundingClientRect().left -
          END_RESERVE
      );
    const stop = observeResize([bar], measure);
    measure();
    return stop;
  }, [strip]);
  return width;
}

export function TabStrip({
  actions,
  activeId: pageId,
  extra = null,
  section = null,
}: {
  readonly actions: TabActions;
  readonly activeId: string | null;
  readonly extra?: ReactNode;
  readonly section?: Section | null;
}) {
  const tabs = useOpenTabs(section);
  const blank = useShownBlankTab();
  const activeId = blank ?? pageId;
  const activeTab = tabs.find((tab) => tab.id === activeId) ?? null;
  useLayoutEffect(() => {
    if (activeTab !== null && !isBlankTab(activeTab)) {
      setCurrentTab(activeTab.id);
      recordRecentPlace(activeTab);
    }
  }, [activeTab]);
  const viewOf = useTabView();
  const strip = useRef<HTMLElement>(null);
  const [frozen, setFrozen] = useState<number | null>(null);
  const reserved = extra === null ? 0 : TAB_MIN_WIDTH + TAB_GAP;
  const width = useStripWidth(strip) - reserved;
  const capacity = tabCapacity(width, tabs.length);
  const activeIndex = tabs.findIndex((tab) => tab.id === activeId);
  const anchor = useTabWindowAnchor();
  const { start, end } = shownRange(tabs.length, capacity, activeIndex, anchor);
  useLayoutEffect(() => {
    if (Number.isFinite(width)) {
      keepTabWindow(start);
    }
  }, [start, width]);
  const hidden = tabs.length - (end - start);
  const overflowing = hidden > 0;
  const hiddenUnread = tabs.some(
    (tab, index) =>
      (index < start || index >= end) && viewOf(tab).indicator !== null
  );
  const cramped = overflowing && slotsBesideMenu(width) === 0;
  const closeFromTab = (id: string, event: MouseEvent<HTMLElement>) => {
    if (event.detail > 0 || event.button === 1) {
      const tab = event.currentTarget.closest("li");
      setFrozen(tab === null ? null : tab.getBoundingClientRect().width);
    }
    actions.close(id);
  };
  const frozenStyle =
    frozen === null
      ? undefined
      : { width: frozen, minWidth: frozen, flexShrink: 0 };
  return (
    <nav
      aria-label="Open tabs"
      className="flex min-w-0 shrink-0 items-center gap-1.5"
      onClickCapture={(event) => {
        const tab =
          event.target instanceof Element
            ? (event.target
                .closest("[data-tab-link]")
                ?.closest<HTMLElement>("[data-tab-id]") ?? null)
            : null;
        if (tab !== null && tab.dataset.tabId !== blank) {
          hideBlankTab();
        }
      }}
      onPointerLeave={() => setFrozen(null)}
      ref={strip}
      style={
        tabs.length > 0
          ? {
              ...MIN_STRIP,
              maxWidth: Number.isFinite(width) ? width + reserved : undefined,
            }
          : undefined
      }
    >
      {tabs.length > 0 || extra !== null ? (
        <ul className="flex min-w-0 items-center gap-1.5">
          {tabs.map((tab, index) => {
            const view = viewOf(tab);
            return (
              <TabContextMenu
                actions={actions}
                key={tab.id}
                tab={tab}
                view={view}
              >
                <StripTab
                  active={tab.id === activeId}
                  hidden={index < start || index >= end}
                  onClose={(event) => closeFromTab(tab.id, event)}
                  style={cramped ? CRAMPED : frozenStyle}
                  tabId={tab.id}
                  view={view}
                />
              </TabContextMenu>
            );
          })}
          {extra}
        </ul>
      ) : null}
      {overflowing ? (
        <TabOverflowMenu
          actions={actions}
          activeId={activeId}
          hidden={hidden}
          hiddenUnread={hiddenUnread}
          tabs={tabs}
        />
      ) : null}
      <NewTabButton onClick={openBlankTab} />
    </nav>
  );
}
