import { flushSync } from "react-dom";
import { focusedPane, paneLayout, takePlaced } from "@/panes/pane-store";

export const PLACED_CARD = "pane-placed";

const cards = () => [
  ...document.querySelectorAll<HTMLElement>("[data-pane-card]"),
];

let current: ViewTransition | null = null;

const still = () =>
  typeof document.startViewTransition !== "function" ||
  matchMedia("(prefers-reduced-motion: reduce)").matches;

export const interruptPaneMotion = () => {
  current?.skipTransition();
  return current !== null;
};

export const animatePanes = (update: () => void) => {
  if (still()) {
    update();
    return;
  }
  takePlaced();
  const root = document.documentElement;
  root.setAttribute("data-pane-motion", "");
  let staying: HTMLElement[] = [];
  let placed: HTMLElement | undefined;
  const transition = document.startViewTransition(() => {
    flushSync(update);
    const id = takePlaced();
    staying = cards();
    placed = staying.find((card) => card.dataset.paneCard === id);
    const lit = paneLayout().columns.length > 0 ? focusedPane() : null;
    for (const card of staying) {
      card.style.setProperty(
        "view-transition-class",
        card.dataset.paneCard === lit
          ? "pane-staying pane-focused"
          : "pane-staying"
      );
    }
    placed?.style.setProperty("view-transition-name", PLACED_CARD);
  });
  current = transition;
  transition.ready.catch(() => undefined);
  transition.finished.finally(() => {
    for (const card of staying) {
      card.style.removeProperty("view-transition-class");
    }
    placed?.style.setProperty(
      "view-transition-name",
      `pane-${placed.dataset.paneCard}`
    );
    if (current === transition) {
      current = null;
      root.removeAttribute("data-pane-motion");
    }
  });
};
