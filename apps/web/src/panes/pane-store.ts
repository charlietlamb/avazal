import { createStore, useStore } from "@/lib/storage/external-store";
import { storedStore } from "@/lib/storage/stored-schema";
import {
  appendDrop,
  EMPTY_LAYOUT,
  evenOut,
  focusOrder,
  insertPane,
  locatePane,
  MAIN_PANE,
  movePane as moveIn,
  newPane,
  type PaneDrop,
  PaneLayout,
  removePane,
  setPaneHref as setHrefIn,
  setWeights,
  stepFocus,
} from "@/panes/pane-layout";
import { paneRoomOf } from "@/panes/pane-room";
import { forgetPaneRouter } from "@/panes/pane-routers";
import type { OpenTab } from "@/tabs/store/tab-schema";

const layoutStore = storedStore("avazal:panes:v1", PaneLayout, EMPTY_LAYOUT);
const focusedStore = createStore<string>(MAIN_PANE);
const zoomedStore = createStore<string | null>(null);
const tabsStore = createStore<ReadonlyMap<string, OpenTab>>(new Map());

export const paneLayout = () => layoutStore.get();
export const focusedPane = () => focusedStore.get();

export const usePaneLayout = () => useStore(layoutStore);
export const useFocusedPane = () => useStore(focusedStore);
export const useZoomedPane = () => useStore(zoomedStore);
export const usePaneTabs = () => useStore(tabsStore);

const cardOf = (id: string) =>
  document.querySelector<HTMLElement>(`[data-pane-card="${id}"]`);

export const focusPane = (id: string, moveFocus = false) => {
  focusedStore.set(id);
  if (moveFocus) {
    requestAnimationFrame(() => {
      const card = cardOf(id);
      if (card !== null && !card.contains(document.activeElement)) {
        card.focus({ preventScroll: true });
      }
    });
  }
};

/* A surface inside a pane reports the tab it shows; the pane header draws it. */
export const reportPaneTab = (id: string, tab: OpenTab) => {
  const known = tabsStore.get();
  if (JSON.stringify(known.get(id)) !== JSON.stringify(tab)) {
    tabsStore.set(new Map(known).set(id, tab));
  }
};

let placed: string | null = null;

/* True for a pane placed a moment ago, so its slot can grow in rather than pop. */
export const justPlaced = (id: string) => placed === id;

const place = (id: string) => {
  placed = id;
  setTimeout(() => {
    if (placed === id) {
      placed = null;
    }
  }, 500);
};

/* New panes always open as a new column at the right edge; moving one is a drag. */
export const openPane = (href: string): string | null => {
  const layout = layoutStore.get();
  if (paneRoomOf(layout) !== "open") {
    return null;
  }
  const pane = newPane(href);
  place(pane.id);
  layoutStore.set(insertPane(layout, pane, appendDrop(layout)));
  zoomedStore.set(null);
  focusPane(pane.id, true);
  return pane.id;
};

export const movePane = (id: string, drop: PaneDrop) => {
  place(id);
  layoutStore.set(moveIn(layoutStore.get(), id, drop));
  focusPane(id, true);
};

export const closePane = (id: string) => {
  const layout = layoutStore.get();
  if (locatePane(layout, id) === null) {
    return;
  }
  const order = focusOrder(layout);
  const before = order[order.indexOf(id) - 1] ?? MAIN_PANE;
  layoutStore.set(removePane(layout, id));
  forgetPaneRouter(id);
  const tabs = new Map(tabsStore.get());
  tabs.delete(id);
  tabsStore.set(tabs);
  if (zoomedStore.get() === id) {
    zoomedStore.set(null);
  }
  if (focusedStore.get() === id) {
    focusPane(before, true);
  }
};

export const closeOtherPanes = (keep: string) => {
  for (const id of focusOrder(layoutStore.get())) {
    if (id !== keep && id !== MAIN_PANE) {
      closePane(id);
    }
  }
  focusPane(keep, true);
};

export const setPaneHref = (id: string, href: string) =>
  layoutStore.set(setHrefIn(layoutStore.get(), id, href));

export const resizePanes = (weights: Readonly<Record<string, number>>) =>
  layoutStore.set(setWeights(layoutStore.get(), weights));

export const evenOutPanes = () => layoutStore.set(evenOut(layoutStore.get()));

export const toggleZoom = (id: string) => {
  const zoomed = zoomedStore.get() === id;
  zoomedStore.set(zoomed || layoutStore.get().columns.length === 0 ? null : id);
  focusPane(id, true);
};

/* The narrow switcher and the zoomed strip show one pane; this picks which. */
export const showPane = (id: string) => {
  if (zoomedStore.get() !== null) {
    zoomedStore.set(id);
  }
  focusPane(id, true);
};

export const restoreLayout = () => zoomedStore.set(null);

export const stepPaneFocus = (by: 1 | -1) => {
  const layout = layoutStore.get();
  if (layout.columns.length === 0) {
    return false;
  }
  const next = stepFocus(layout, focusedStore.get(), by);
  if (zoomedStore.get() !== null) {
    zoomedStore.set(next);
  }
  focusPane(next, true);
  return true;
};
