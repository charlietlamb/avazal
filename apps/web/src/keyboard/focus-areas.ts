const AREAS = '[data-sidebar="sidebar"], main, [data-pane-surface]';

const LANDING =
  '[aria-current="page"], [data-active="true"], a[href], button:not([disabled]), input, textarea, [tabindex="0"]';

const isVisible = (element: HTMLElement) => element.getClientRects().length > 0;

const areasIn = (root: Document) =>
  [...root.querySelectorAll<HTMLElement>(AREAS)].filter(
    (area, _, all) =>
      isVisible(area) &&
      !all.some((outer) => outer !== area && outer.contains(area))
  );

export const stepFocusArea = (root: Document, by: 1 | -1) => {
  const areas = areasIn(root);
  if (areas.length === 0) {
    return false;
  }
  const current = areas.findIndex((area) => area.contains(root.activeElement));
  const next =
    areas[current === -1 ? 0 : (current + by + areas.length) % areas.length];
  const landing = next?.querySelector<HTMLElement>(LANDING) ?? next;
  if (landing === undefined || landing === null) {
    return false;
  }
  if (landing === next && !next.hasAttribute("tabindex")) {
    next.tabIndex = -1;
  }
  landing.focus({ preventScroll: true });
  return true;
};
