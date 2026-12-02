import {
  insertPane,
  isFull,
  openDrop,
  type Pane,
  type PaneLayout,
  panesOf,
  removePane,
  type ThreadSource,
} from "@/panes/pane-layout";

export const threadPlace = (href: string) => {
  const { pathname, searchParams } = new URL(href, "http://pane");
  const conversation = searchParams.get("conversation");
  const preview = searchParams.get("open");
  if (conversation !== null || preview !== null) {
    return JSON.stringify([pathname, conversation, preview]);
  }
  return JSON.stringify([
    pathname,
    searchParams.get("workspace"),
    searchParams.get("view"),
  ]);
};

export const sameThreadSource = (
  a: ThreadSource | undefined,
  b: ThreadSource
) => a?.card === b.card && a.place === b.place;

export const showThreadsAt = (
  layout: PaneLayout,
  card: string,
  place: string | null
): PaneLayout => {
  const source = place === null ? null : { card, place };
  const belongs = (pane: Pane) => pane.threadSource?.card === card;
  const matches = (pane: Pane) =>
    source !== null && sameThreadSource(pane.threadSource, source);
  const leaving = panesOf(layout).filter(
    (pane) => belongs(pane) && !matches(pane)
  );
  const parked = layout.parked ?? [];
  const arriving = parked.find(matches);
  if (leaving.length === 0 && arriving === undefined && place !== null) {
    return layout;
  }
  const without = leaving.reduce(
    (next, pane) => removePane(next, pane.id),
    layout
  );
  const restore = arriving !== undefined && !isFull(without);
  const next = restore
    ? insertPane(without, arriving, openDrop(without, card))
    : without;
  const remaining = parked.filter((pane) =>
    place === null ? !belongs(pane) : !restore || pane !== arriving
  );
  if (next === layout && remaining.length === parked.length) {
    return layout;
  }
  return {
    ...next,
    parked: place === null ? remaining : [...remaining, ...leaving],
  };
};
