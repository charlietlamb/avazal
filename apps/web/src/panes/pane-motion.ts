import { flushSync } from "react-dom";
import { takePlaced } from "@/panes/pane-store";

export const PLACED_CARD = "pane-placed";

const DROP_ZONE = '[data-pane-drop-zone]:not([data-pane-drop-zone="tab"])';

let current: ViewTransition | null = null;

const still = () =>
  typeof document.startViewTransition !== "function" ||
  matchMedia("(prefers-reduced-motion: reduce)").matches;

export const interruptLayoutMotion = () => {
  current?.skipTransition();
  return current !== null;
};

export const animateLayout = (
  update: () => void,
  { leaving = false }: { leaving?: boolean } = {}
) => {
  if (still()) {
    update();
    return;
  }
  takePlaced();
  const root = document.documentElement;
  root.dataset.layoutMotion = "old";
  root.toggleAttribute("data-layout-leaving", leaving);
  const dropped = document.querySelector(DROP_ZONE) !== null;
  let placed: HTMLElement | null = null;
  const transition = document.startViewTransition(() => {
    flushSync(update);
    root.dataset.layoutMotion = "new";
    const id = takePlaced();
    placed =
      id === null || !dropped
        ? null
        : document.querySelector<HTMLElement>(`[data-pane-card="${id}"]`);
    placed?.style.setProperty("view-transition-name", PLACED_CARD);
  });
  current = transition;
  transition.ready.catch(() => undefined);
  transition.finished.finally(() => {
    placed?.style.setProperty(
      "view-transition-name",
      `pane-${placed.dataset.paneCard}`
    );
    if (current === transition) {
      current = null;
      delete root.dataset.layoutMotion;
      delete root.dataset.layoutLeaving;
    }
  });
};
