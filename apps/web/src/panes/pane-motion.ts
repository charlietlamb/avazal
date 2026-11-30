import { flushSync } from "react-dom";
import { holdLayout, releaseLayout, takePlaced } from "@/panes/pane-store";

export const PLACED_CARD = "pane-placed";

const DROP_ZONE = '[data-pane-drop-zone]:not([data-pane-drop-zone="tab"])';

const PLANES = '[data-pane-card], [data-slot="sidebar"][data-state="expanded"]';

let current: ViewTransition | null = null;

const MOTION_KEY = "plane-motion";

let keyed = false;

if (typeof document !== "undefined") {
  document.addEventListener("keydown", () => (keyed = true), true);
  document.addEventListener("pointerdown", () => (keyed = false), true);
}

const planeMotion = () => {
  const chosen = new URLSearchParams(window.location.search).get(MOTION_KEY);
  if (chosen !== null) {
    localStorage.setItem(MOTION_KEY, chosen);
  }
  return chosen ?? localStorage.getItem(MOTION_KEY) ?? "a";
};

const planes = () =>
  new Set(
    Array.from(
      document.querySelectorAll<HTMLElement>(PLANES),
      (plane) => plane.dataset.paneCard ?? "sidebar"
    )
  );

export const interruptLayoutMotion = () => {
  current?.skipTransition();
  return current !== null;
};

export const animateLayout = (update: () => void) => {
  if (keyed || typeof document.startViewTransition !== "function") {
    update();
    return;
  }
  takePlaced();
  holdLayout();
  const root = document.documentElement;
  root.dataset.planeMotion = planeMotion();
  root.dataset.layoutMotion = "old";
  const before = planes();
  const dropped = document.querySelector(DROP_ZONE) !== null;
  let placed: HTMLElement | null = null;
  const transition = document.startViewTransition(() => {
    flushSync(update);
    root.dataset.layoutMotion = "new";
    const after = planes();
    root.toggleAttribute(
      "data-layout-closing",
      [...before].some((plane) => !after.has(plane))
    );
    root.toggleAttribute(
      "data-layout-sidebar",
      before.has("sidebar") !== after.has("sidebar")
    );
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
      releaseLayout();
      delete root.dataset.layoutMotion;
      root.removeAttribute("data-layout-closing");
      root.removeAttribute("data-layout-sidebar");
    }
  });
};
