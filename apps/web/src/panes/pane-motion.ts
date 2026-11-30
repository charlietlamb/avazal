import { flushSync } from "react-dom";
import { holdLayout, releaseLayout, takePlaced } from "@/panes/pane-store";

export const PLACED_CARD = "pane-placed";

const DROP_ZONE = '[data-pane-drop-zone]:not([data-pane-drop-zone="tab"])';

const PLANES = '[data-pane-card], [data-slot="sidebar"][data-state="expanded"]';

let current: ViewTransition | null = null;

let keyed = false;

if (typeof document !== "undefined") {
  document.addEventListener("keydown", () => (keyed = true), true);
  document.addEventListener("pointerdown", () => (keyed = false), true);
}

interface Plane {
  readonly docked: boolean;
  readonly left: number;
  readonly right: number;
}

type Planes = ReadonlyMap<string, Plane>;

const planes = (): Planes =>
  new Map(
    Array.from(document.querySelectorAll<HTMLElement>(PLANES), (plane) => {
      const { left, right } = plane.getBoundingClientRect();
      return [
        plane.dataset.paneCard ?? "sidebar",
        { docked: plane.hasAttribute("data-pane-docked"), left, right },
      ];
    })
  );

const edgeTravel = (from: Planes, to: Planes, pane: Plane) => {
  const beside = [...from]
    .filter(([id, card]) => to.has(id) && card.right <= pane.left + 1)
    .sort(([, one], [, two]) => two.right - one.right)[0];
  const landed = beside === undefined ? undefined : to.get(beside[0]);
  return beside === undefined || landed === undefined
    ? null
    : Math.abs(landed.right - beside[1].right);
};

const dockTravel = (before: Planes, after: Planes) => {
  for (const [id, pane] of after) {
    if (pane.docked && !before.has(id)) {
      return edgeTravel(after, before, pane);
    }
  }
  for (const [id, pane] of before) {
    if (pane.docked && !after.has(id)) {
      return edgeTravel(before, after, pane);
    }
  }
  return null;
};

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
      [...before.keys()].some((plane) => !after.has(plane))
    );
    const travel = dockTravel(before, after);
    if (travel === null || travel < 1) {
      root.style.removeProperty("--dock-travel");
    } else {
      root.style.setProperty("--dock-travel", `${travel}px`);
    }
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
      root.style.removeProperty("--dock-travel");
    }
  });
};
