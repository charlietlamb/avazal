export interface Anchor {
  readonly selector: string;
  readonly top: number;
}

export const anchoredScrollTop = (
  scrollTop: number,
  before: number,
  after: number
) => scrollTop + (after - before);

export const anchorFor = (
  root: ParentNode,
  selector: string
): Anchor | null => {
  const element = root.querySelector(selector);
  return element
    ? { selector, top: element.getBoundingClientRect().top }
    : null;
};

export const restoreAnchor = (root: ParentNode, anchor: Anchor) => {
  const element = root.querySelector(anchor.selector);
  const scroller = element?.closest("article");
  if (!(element && scroller)) {
    return;
  }
  scroller.scrollTop = anchoredScrollTop(
    scroller.scrollTop,
    anchor.top,
    element.getBoundingClientRect().top
  );
};
