import { observeResize } from "@avazal/ui/lib/state/observe-resize";
import {
  type MouseEvent,
  type ReactNode,
  type RefObject,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { TabContextMenu } from "@/components/tabs/menu/tab-context-menu";
import { IncomingTab } from "@/components/tabs/strip/incoming-tab";
import { NewTabButton } from "@/components/tabs/strip/new-tab-button";
import { StripTab } from "@/components/tabs/strip/strip-tab";
import { TabOverflowMenu } from "@/components/tabs/strip/tab-overflow-menu";
import { useNewTabSlide } from "@/components/tabs/strip/use-new-tab-slide";
import { useTabView } from "@/components/tabs/tab-view";
import { useIncomingTab } from "@/panes/drag/pane-drag";
import {
  shownRange,
  slotsBesideMenu,
  TAB_GAP,
  TAB_MIN_WIDTH,
  tabCapacity,
} from "@/tabs/bar/tab-layout";
import { useActiveTab } from "@/tabs/navigation/use-active-tab";
import type { TabActions } from "@/tabs/navigation/use-tab-actions";
import type { Section } from "@/tabs/store/tab-schema";
import { hideBlankTab, openBlankTab } from "@/tabs/store/tab-store";
import { keepTabWindow, useTabWindowAnchor } from "@/tabs/store/tab-window";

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
  const { activeId, blank, tabs } = useActiveTab(section, pageId);
  const viewOf = useTabView();
  const strip = useRef<HTMLElement>(null);
  const [frozen, setFrozen] = useState<number | null>(null);
  const reserved = extra === null ? 0 : TAB_MIN_WIDTH + TAB_GAP;
  const width = useStripWidth(strip) - reserved;
  const incoming = useIncomingTab();
  const previewing = incoming !== null;
  useNewTabSlide(strip, previewing);
  const slots = previewing ? tabs.length + 1 : tabs.length;
  const capacity = tabCapacity(width, slots);
  const activeIndex = previewing
    ? tabs.length
    : tabs.findIndex((tab) => tab.id === activeId);
  const anchor = useTabWindowAnchor();
  const { start, end } = shownRange(slots, capacity, activeIndex, anchor);
  useLayoutEffect(() => {
    if (Number.isFinite(width) && !previewing) {
      keepTabWindow(start);
    }
  }, [start, width, previewing]);
  const hidden = slots - (end - start);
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
      className="flex min-w-0 shrink-0 items-center gap-1"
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
      {tabs.length > 0 || previewing || extra !== null ? (
        <ul className="flex min-w-0 items-center gap-1">
          {tabs.map((tab, index) => {
            const view = viewOf(tab);
            return (
              <TabContextMenu
                actions={actions}
                active={tab.id === activeId}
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
          {previewing ? <IncomingTab label={incoming} /> : null}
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
