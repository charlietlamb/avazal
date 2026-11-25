import { flushSync } from "react-dom";
import { holdLayout, releaseLayout, takePlaced } from "@/panes/pane-store";

export const PLACED_CARD = "pane-placed";

const DROP_ZONE = '[data-pane-drop-zone]:not([data-pane-drop-zone="tab"])';

let current: ViewTransition | null = null;

const still = () =>
  typeof document.startViewTransition !== "function" ||
  matchMedia("(prefers-reduced-motion: reduce)").matches;

const dockedCards = () =>
  new Set(
    Array.from(
      document.querySelectorAll<HTMLElement>("[data-pane-docked]"),
      (card) => card.dataset.paneCard
    )
  );

const pace = (leaving: boolean, before: ReadonlySet<string | undefined>) => {
  const after = dockedCards();
  if ([...after].some((id) => !before.has(id))) {
    return "dock";
  }
  if ([...before].some((id) => !after.has(id))) {
    return "undock";
  }
  return leaving ? "leave" : "";
};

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
  holdLayout();
  const root = document.documentElement;
  root.dataset.layoutMotion = "old";
  const docked = dockedCards();
  const dropped = document.querySelector(DROP_ZONE) !== null;
  let placed: HTMLElement | null = null;
  const transition = document.startViewTransition(() => {
    flushSync(update);
    root.dataset.layoutMotion = "new";
    root.dataset.layoutPace = pace(leaving, docked);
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
      delete root.dataset.layoutPace;
    }
  });
};
