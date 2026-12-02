import { VIEWABLE_PATH } from "@avazal/schema/refs/viewable";
import { Schema } from "effect";
import { useMemo } from "react";
import { flushSync } from "react-dom";
import { parseChatSearch } from "@/chat/search/parse-chat-search";
import {
  createStore,
  type ExternalStore,
  useStore,
  useStoreLater,
} from "@/lib/storage/external-store";
import { storedStore } from "@/lib/storage/stored-schema";
import { prepareItemPane } from "@/panes/item-pane-preparation";
import {
  EMPTY_LAYOUT,
  evenOut,
  focusOrder,
  insertPane,
  locatePane,
  MAIN_PANE,
  moveBeside,
  movePane as moveIn,
  newPane,
  openDrop,
  type Pane,
  type PaneDrop,
  PaneLayout,
  panesOf,
  pinPane,
  removePane,
  type SplitSide,
  setPaneHref as setHrefIn,
  setWeights,
  splitDrop,
  stepFocus,
  type ThreadSource,
  withMain,
} from "@/panes/pane-layout";
import { paneRoomOf } from "@/panes/pane-room";
import {
  forgetPaneRouter,
  mainRouter,
  paneRouterFor,
} from "@/panes/pane-routers";
import {
  sameThreadSource,
  showThreadsAt,
  threadPlace,
} from "@/panes/thread-placement";
import type { OpenTab } from "@/tabs/store/tab-schema";
import { watchTabMoves } from "@/tabs/store/tab-store";

/* Each tab keeps its own split: switching tabs swaps the grid, coming back restores it. */
const PaneState = Schema.Struct({
  tab: Schema.String,
  layouts: Schema.Record({ key: Schema.String, value: PaneLayout }),
});
type PaneState = typeof PaneState.Type;

/* Before any tab reports itself, panes belong to the window. */
const NO_TAB = "window";
const EMPTY_STATE: PaneState = { tab: NO_TAB, layouts: {} };

const stateStore = storedStore("avazal:panes:v2", PaneState, EMPTY_STATE);

/* Cached so a layout saved before the main card had a column reads back as
   the same object each time. */
const placedMain = new WeakMap<PaneLayout, PaneLayout>();

const layoutOf = (state: PaneState) => {
  const layout = state.layouts[state.tab];
  if (layout === undefined) {
    return EMPTY_LAYOUT;
  }
  if (layout.columns.length === 0) {
    return layout;
  }
  const placed = placedMain.get(layout) ?? withMain(layout);
  placedMain.set(layout, placed);
  return placed;
};

const withLayout = (
  layouts: PaneState["layouts"],
  tab: string,
  layout: PaneLayout | undefined
) => {
  const { [tab]: _old, ...rest } = layouts;
  return layout === undefined ||
    (layout.columns.length === 0 && !layout.parked?.length)
    ? rest
    : { ...rest, [tab]: layout };
};

const layoutStore: ExternalStore<PaneLayout> = {
  get: () => layoutOf(stateStore.get()),
  serverValue: EMPTY_LAYOUT,
  set: (layout) => {
    const state = stateStore.get();
    if (layout !== layoutOf(state)) {
      stateStore.set({
        ...state,
        layouts: withLayout(state.layouts, state.tab, layout),
      });
    }
  },
  subscribe: stateStore.subscribe,
};

const focusedStore = createStore<string>(MAIN_PANE);
const zoomedStore = createStore<string | null>(null);
const tabsStore = createStore<ReadonlyMap<string, OpenTab>>(new Map());

export const paneLayout = () => layoutStore.get();
export const focusedPane = () => focusedStore.get();

export const usePaneLayout = () => useStore(stateStore, layoutOf);
export const usePaneSplit = () =>
  useStore(stateStore, (state) => layoutOf(state).columns.length > 0);
const HREF_GAP = "\n";
const NO_HREFS: readonly string[] = [];
export const usePaneHrefs = () => {
  const joined = useStore(stateStore, (state) =>
    panesOf(layoutOf(state))
      .map((pane) => pane.href)
      .join(HREF_GAP)
  );
  return useMemo(
    () => (joined === "" ? NO_HREFS : joined.split(HREF_GAP)),
    [joined]
  );
};
export const useFocusedPane = () => useStore(focusedStore);
export const useZoomedPane = () => useStore(zoomedStore);
export const usePaneTabs = () => useStore(tabsStore);
export const useContextualThreadPane = (id: string) =>
  useStore(
    stateStore,
    (state) => locatePane(layoutOf(state), id)?.pane.threadSource !== undefined
  );

const cardOf = (id: string) =>
  document.querySelector<HTMLElement>(`[data-pane-card="${id}"]`);

export const focusedPaneCard = () => cardOf(focusedStore.get());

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

const place = (id: string) => {
  placed = id;
};

export const takePlaced = () => {
  const id = placed;
  placed = null;
  return id;
};

const cardAt = (origin: Element | null) =>
  origin?.closest<HTMLElement>("[data-pane-card]")?.dataset.paneCard ?? null;

const placementOf = (layout: PaneLayout, at: PaneDrop | Element | null) =>
  at === null || at instanceof Element
    ? { drop: openDrop(layout, cardAt(at)), pinned: false }
    : { drop: at, pinned: true };

interface PaneFocus {
  readonly focus?: boolean;
}

/* A drag or split drops a pane exactly there and pins it; anything else opens
   right of the card it came from. Splitting a column needs no extra width. */
export const openPane = (
  href: string,
  at: PaneDrop | Element | null = null,
  { focus = true }: PaneFocus = {},
  prepared?: Pane
): string | null => {
  const layout = layoutStore.get();
  const room = paneRoomOf(layout);
  const { drop, pinned } = placementOf(layout, at);
  const fits = drop.kind === "stack" ? room !== "full" : room === "open";
  if (!fits) {
    return null;
  }
  const next = prepared ?? newPane(href);
  const pane = pinned ? { ...next, pinned } : next;
  place(pane.id);
  layoutStore.set(insertPane(layout, pane, drop));
  zoomedStore.set(null);
  if (focus) {
    focusPane(pane.id, true);
  }
  return pane.id;
};

const hrefOf = (id: string) =>
  id === MAIN_PANE
    ? mainRouter()?.state.location.href
    : locatePane(layoutStore.get(), id)?.pane.href;

/* The same place again, beside or under the card it was split from. */
export const splitPane = (id: string, side: SplitSide) => {
  const href = hrefOf(id);
  const drop = splitDrop(layoutStore.get(), id, side);
  return href === undefined || drop === null ? null : openPane(href, drop);
};

/* The router behind the focused card, so ⌘[ and ⌘] go back where you are. */
export const focusedRouter = () => {
  const pane = locatePane(layoutStore.get(), focusedStore.get())?.pane;
  return pane === undefined ? mainRouter() : paneRouterFor(pane.id, pane.href);
};

export const keepPaneOpen = (id: string) =>
  layoutStore.set(pinPane(layoutStore.get(), id));

export const movePane = (id: string, drop: PaneDrop) => {
  place(id);
  layoutStore.set(pinPane(moveIn(layoutStore.get(), id, drop), id));
  focusPane(id, true);
};

const closeMain = () => {
  const next = panesOf(layoutStore.get())[0];
  if (next === undefined || !closePane(next.id)) {
    return false;
  }
  mainRouter()
    ?.navigate({ href: next.href })
    .catch(() => undefined);
  focusPane(MAIN_PANE, true);
  return true;
};

const setVisibleLayout = (layout: PaneLayout, returnFocus?: string) => {
  layoutStore.set(layout);
  const missing = (id: string) =>
    id !== MAIN_PANE && locatePane(layout, id) === null;
  if (missing(focusedStore.get())) {
    const fallback = returnFocus ?? MAIN_PANE;
    focusPane(
      missing(fallback) ? MAIN_PANE : fallback,
      returnFocus !== undefined
    );
  }
  const zoomed = zoomedStore.get();
  if (zoomed !== null && (missing(zoomed) || layout.columns.length === 0)) {
    zoomedStore.set(null);
  }
};

export const closePane = (id: string): boolean => {
  if (id === MAIN_PANE) {
    return closeMain();
  }
  const layout = layoutStore.get();
  if (locatePane(layout, id) === null) {
    return false;
  }
  const order = focusOrder(layout);
  const before = order[order.indexOf(id) - 1] ?? MAIN_PANE;
  const remaining = removePane(layout, id);
  const next = showThreadsAt(remaining, id, null);
  setVisibleLayout(next, before);
  const tabs = new Map(tabsStore.get());
  for (const pane of [
    id,
    ...[...panesOf(remaining), ...(remaining.parked ?? [])]
      .filter((pane) => pane.threadSource?.card === id)
      .map((pane) => pane.id),
  ]) {
    forgetPaneRouter(pane);
    tabs.delete(pane);
  }
  tabsStore.set(tabs);
  return true;
};

export const closeOtherPanes = (keep: string) => {
  const source = locatePane(layoutStore.get(), keep)?.pane.threadSource;
  if (source !== undefined && source.card !== MAIN_PANE) {
    keepPaneOpen(keep);
  }
  for (const id of focusOrder(layoutStore.get())) {
    if (id !== keep && id !== MAIN_PANE) {
      closePane(id);
    }
  }
  focusPane(keep, true);
};

export const setPaneHref = (id: string, href: string) => {
  const layout = layoutStore.get();
  if (locatePane(layout, id) !== null) {
    setVisibleLayout(
      showThreadsAt(setHrefIn(layout, id, href), id, threadPlace(href))
    );
  }
};

export const syncMainThreads = (href: string) =>
  setVisibleLayout(
    showThreadsAt(layoutStore.get(), MAIN_PANE, threadPlace(href))
  );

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

const forgetPanes = (layout: PaneLayout | undefined) => {
  if (layout !== undefined) {
    for (const pane of [...panesOf(layout), ...(layout.parked ?? [])]) {
      forgetPaneRouter(pane.id);
    }
  }
};

/* The tab strip calls this with the tab on screen; its split comes back with it. */
export const showTabPanes = (tab: string) => {
  const state = stateStore.get();
  if (state.tab === tab) {
    return;
  }
  stateStore.set({ ...state, tab });
  zoomedStore.set(null);
  focusedStore.set(MAIN_PANE);
  const href = mainRouter()?.state.location.href;
  if (href !== undefined) {
    syncMainThreads(href);
  }
};

/* A tab that navigates in place keeps its split; a closed tab drops it. */
watchTabMoves((from, to) => {
  const state = stateStore.get();
  const layout = state.layouts[from];
  if (layout === undefined && state.tab !== from) {
    return;
  }
  if (to === null) {
    forgetPanes(layout);
    stateStore.set({
      ...state,
      layouts: withLayout(state.layouts, from, undefined),
    });
    return;
  }
  stateStore.set({
    tab: state.tab === from ? to : state.tab,
    layouts: withLayout(
      withLayout(state.layouts, from, undefined),
      to,
      state.layouts[to] ?? layout
    ),
  });
});

const isChat = (url: URL) =>
  url.pathname.endsWith("/chat") || url.pathname.startsWith("/chat/");

/* A chat thread; mail links carry `thread` too, but those are emails. */
const isThread = (url: URL) => isChat(url) && url.searchParams.has("thread");

const isTaskItem = (url: URL) => isChat(url) && url.searchParams.has("item");

const isCanvasComments = (url: URL) =>
  isChat(url) && url.searchParams.has("comments");

const showsCanvasComments = (pane: Pane) =>
  isCanvasComments(new URL(pane.href, "http://pane"));

/* The split pane of this tab that shows canvas comments, if any. */
export const useCommentsSplit = () =>
  useStore(
    stateStore,
    (state) => panesOf(layoutOf(state)).find(showsCanvasComments) ?? null
  );

const itemOf = (href: string) => {
  const url = new URL(href, "http://pane");
  return isTaskItem(url) ? url.searchParams.get("item") : null;
};

const itemPaneOf = (state: PaneState) =>
  panesOf(layoutOf(state))
    .map((pane) => itemOf(pane.href))
    .find((item) => item !== null) ?? null;

/* The list item a split pane of this tab shows, as its `item` param. */
export const useItemPane = () => useStoreLater(stateStore, itemPaneOf);

const threadOf = (href: string) => {
  const url = new URL(href, "http://pane");
  return isThread(url) ? parseChatSearch(url.search).thread : null;
};

const showsThread = (layout: PaneLayout, rootId: string | null) =>
  rootId !== null &&
  panesOf(layout).some((pane) => threadOf(pane.href) === rootId);

const heldStore = createStore<{
  readonly layout: PaneLayout;
  readonly released: boolean;
} | null>(null);

export const holdLayout = () =>
  heldStore.set({ layout: layoutStore.get(), released: false });

export const releaseLayout = () => {
  const held = heldStore.get();
  heldStore.set(held === null ? null : { ...held, released: true });
};

stateStore.subscribe(() => {
  if (heldStore.get()?.released) {
    heldStore.set(null);
  }
});

export type ThreadMark = "open" | "fading" | "closed";

export const useThreadPaneMark = (rootId: string | null): ThreadMark => {
  const open = useStore(stateStore, (state) =>
    showsThread(layoutOf(state), rootId)
  );
  const held = useStore(heldStore, (value) => {
    if (value === null || !showsThread(value.layout, rootId)) {
      return "closed";
    }
    return value.released ? "fading" : "open";
  });
  return open ? "open" : held;
};

const isAgentRun = (url: URL) =>
  url.pathname === "/agents" && url.searchParams.has("run");

export const isDockedPane = (href: string) => {
  const url = new URL(href, "http://pane");
  return (
    isThread(url) || isTaskItem(url) || isCanvasComments(url) || isAgentRun(url)
  );
};

export const hasPaneGrid = () =>
  document.querySelector("[data-pane-grid]") !== null;

const reusePane = (
  layout: PaneLayout,
  target: Pane,
  href: string,
  from: string | null,
  { focus = true }: PaneFocus
) => {
  const moved = moveBeside(layout, target.id, from);
  if (moved !== layout) {
    place(target.id);
    layoutStore.set(moved);
  }
  if (target.href !== href) {
    paneRouterFor(target.id, target.href)
      .navigate({ href })
      .catch(() => undefined);
  }
  zoomedStore.set(null);
  if (focus) {
    focusPane(target.id, true);
  }
  return target.id;
};

const openPaneOfKind = (
  href: string,
  origin: Element | null,
  kind: (url: URL) => boolean,
  options: PaneFocus = {}
) => {
  if (!hasPaneGrid()) {
    return null;
  }
  const layout = layoutStore.get();
  const panes = panesOf(layout);
  const same = panes.find((pane) => kind(new URL(pane.href, "http://pane")));
  const target =
    same ??
    (paneRoomOf(layout) === "open"
      ? undefined
      : panes.findLast((pane) => !isThread(new URL(pane.href, "http://pane"))));
  return target === undefined
    ? openPane(href, origin, options)
    : reusePane(layout, target, href, cardAt(origin), options);
};

export const openThreadPane = (
  href: string,
  origin: Element | null,
  source: ThreadSource,
  options: PaneFocus = {}
) => {
  const layout = layoutStore.get();
  const panes = panesOf(layout);
  const existing =
    panes.find(
      (pane) => pane.threadSource === undefined && pane.href === href
    ) ?? panes.find((pane) => sameThreadSource(pane.threadSource, source));
  return existing === undefined
    ? openPane(href, origin, options, {
        ...newPane(href),
        threadSource: source,
      })
    : reusePane(layout, existing, href, source.card, options);
};

export const openRunPane = (href: string, origin: Element | null) =>
  openPaneOfKind(href, origin, isAgentRun);

let itemRequest = 0;

const needsItemPane = () => {
  const layout = layoutStore.get();
  return (
    paneRoomOf(layout) === "open" &&
    !panesOf(layout).some((pane) =>
      isTaskItem(new URL(pane.href, "http://pane"))
    )
  );
};

export const openItemPane = async (href: string, origin: Element | null) => {
  const request = ++itemRequest;
  if (!needsItemPane()) {
    openPaneOfKind(href, origin, isTaskItem, { focus: false });
    return;
  }
  const { tab } = stateStore.get();
  const location = mainRouter()?.state.location.href;
  const pane = await prepareItemPane(href).catch(() => null);
  const current =
    request === itemRequest &&
    stateStore.get().tab === tab &&
    mainRouter()?.state.location.href === location &&
    hasPaneGrid() &&
    origin?.isConnected !== false;
  let opened: string | null = null;
  if (current) {
    flushSync(() => {
      opened =
        pane !== null && needsItemPane()
          ? openPane(pane.href, origin, { focus: false }, pane)
          : openPaneOfKind(href, origin, isTaskItem, { focus: false });
    });
  }
  if (pane !== null && opened !== pane.id) {
    forgetPaneRouter(pane.id);
  }
};

export const openCommentsPane = (href: string, origin: Element | null) =>
  openPaneOfKind(href, origin, isCanvasComments);

export const openViewablePane = (href: string, origin: Element | null) =>
  openPaneOfKind(href, origin, (url) => VIEWABLE_PATH.test(url.pathname));

export const openObjectPane = (
  href: string,
  origin: Element | null,
  param: string
) => {
  const { pathname } = new URL(href, "http://pane");
  return openPaneOfKind(
    href,
    origin,
    (url) => url.pathname === pathname && url.searchParams.has(param)
  );
};
