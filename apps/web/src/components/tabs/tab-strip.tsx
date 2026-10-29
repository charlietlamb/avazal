import { observeResize } from "@avazal/ui/lib/observe-resize";
import {
  type MouseEvent,
  type ReactNode,
  type RefObject,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { StripTab } from "@/components/tabs/strip-tab";
import { TabContextMenu } from "@/components/tabs/tab-context-menu";
import { TabOverflowMenu } from "@/components/tabs/tab-overflow-menu";
import { useTabView } from "@/components/tabs/tab-view";
import {
  type Section,
  shownRange,
  slotsBesideMenu,
  TAB_GAP,
  TAB_MIN_WIDTH,
  tabCapacity,
} from "@/tabs/tab-model";
import { useOpenTabs } from "@/tabs/tab-store";
import { keepTabWindow, useTabWindowAnchor } from "@/tabs/tab-window";
import type { TabActions } from "@/tabs/use-tab-actions";

const UNMEASURED = Number.POSITIVE_INFINITY;
const CRAMPED = { minWidth: 0 } as const;
const MIN_STRIP = { minWidth: 200 } as const;

const shownChildren = (element: Element) =>
  [...element.children].filter(
    (child) => child.getBoundingClientRect().width > 0
  );

const freeSpaceIn = (element: Element | null) => {
  if (!(element instanceof HTMLElement)) {
    return 0;
  }
  const children = shownChildren(element);
  const first = children.at(0)?.getBoundingClientRect();
  const last = children.at(-1)?.getBoundingClientRect();
  const used = first && last ? last.right - first.left : 0;
  return Math.max(0, element.clientWidth - used);
};

function useStripWidth(strip: RefObject<HTMLElement | null>) {
  const [width, setWidth] = useState(UNMEASURED);
  useLayoutEffect(() => {
    const element = strip.current;
    if (element === null) {
      return;
    }
    const after = element.nextElementSibling;
    const measure = () => setWidth(element.clientWidth + freeSpaceIn(after));
    const stop = observeResize(
      after === null ? [element] : [element, after, ...after.children],
      measure
    );
    measure();
    return stop;
  }, [strip]);
  return width;
}

export function TabStrip({
  actions,
  activeId,
  extra = null,
  newTab,
  section = null,
}: {
  readonly actions: TabActions;
  readonly activeId: string | null;
  readonly extra?: ReactNode;
  readonly newTab: ReactNode;
  readonly section?: Section | null;
}) {
  const tabs = useOpenTabs(section);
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
      className="flex min-w-0 items-center gap-1.5"
      onPointerLeave={() => setFrozen(null)}
      ref={strip}
      style={tabs.length > 0 ? MIN_STRIP : undefined}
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
      {newTab}
    </nav>
  );
}
