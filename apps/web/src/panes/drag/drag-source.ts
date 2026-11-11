import { openTabInPane } from "@/panes/open-tab-in-pane";
import { opensAsPane, type PaneDrop } from "@/panes/pane-layout";
import { openPane } from "@/panes/pane-store";

export type DragSource =
  | {
      readonly kind: "open";
      readonly href: string;
      readonly label: string;
      /* Set when the link is a tab in the strip: dropping it moves the tab. */
      readonly tab?: string;
    }
  | { readonly kind: "move"; readonly pane: string; readonly label: string };

/* Links here open a pane when dragged: the tab strips and the app sidebars. */
const LINK_SOURCES =
  '[data-tab-strip], [data-sidebar="sidebar"], [data-pane-links]';

/* Press-to-navigate would move the main view under a drag, so these wait for the click. */
export const isDraggableLink = (link: Element) =>
  link.closest(LINK_SOURCES) !== null;

const CONTROLS = "button, input, textarea, [role=menuitem], [contenteditable]";

const labelOf = (link: HTMLAnchorElement) =>
  (
    link.closest<HTMLElement>("[title]")?.title ||
    link.querySelector(".truncate")?.textContent ||
    link.textContent ||
    ""
  ).trim();

export const sourceAt = (
  target: EventTarget | null,
  anyLink = false
): DragSource | null => {
  if (!(target instanceof Element) || target.closest(CONTROLS) !== null) {
    return null;
  }
  const header = target.closest<HTMLElement>("[data-pane-drag]");
  if (header !== null) {
    return {
      kind: "move",
      pane: header.dataset.paneDrag ?? "",
      label: header.querySelector("[data-pane-title]")?.textContent ?? "",
    };
  }
  const link = target.closest<HTMLAnchorElement>("a[href]");
  if (link === null || !(anyLink || isDraggableLink(link))) {
    return null;
  }
  const url = new URL(link.href, window.location.href);
  if (url.origin !== window.location.origin || !opensAsPane(url.pathname)) {
    return null;
  }
  return {
    kind: "open",
    href: `${url.pathname}${url.search}${url.hash}`,
    label: labelOf(link),
    tab: link.closest<HTMLElement>("[data-tab-id]")?.dataset.tabId,
  };
};

export const openSource = (
  source: DragSource & { kind: "open" },
  drop?: PaneDrop
) =>
  source.tab === undefined
    ? openPane(source.href, drop)
    : openTabInPane(source.tab, source.href, drop);
