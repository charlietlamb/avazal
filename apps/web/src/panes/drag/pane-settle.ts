import { flushSync } from "react-dom";
import { placedPane } from "@/panes/pane-store";

export const DROPPED_CARD = "pane-dropped";

let settling = false;

export const isSettling = () => settling;

const still = () =>
  typeof document.startViewTransition !== "function" ||
  matchMedia("(prefers-reduced-motion: reduce)").matches;

export const settle = (update: () => void) => {
  if (still()) {
    update();
    return;
  }
  const root = document.documentElement;
  root.setAttribute("data-pane-settling", "");
  let card: HTMLElement | null = null;
  const transition = document.startViewTransition(() => {
    settling = true;
    try {
      flushSync(update);
    } finally {
      settling = false;
    }
    const id = placedPane();
    card =
      id === null
        ? null
        : document.querySelector<HTMLElement>(`[data-pane-card="${id}"]`);
    card?.style.setProperty("view-transition-name", DROPPED_CARD);
  });
  transition.ready.catch(() => undefined);
  transition.finished.finally(() => {
    card?.style.setProperty(
      "view-transition-name",
      `pane-${card.dataset.paneCard}`
    );
    root.removeAttribute("data-pane-settling");
  });
};
