export const PRESS_NAVIGATE = { "data-press-navigate": "" } as const;

const PRIMARY_BUTTON = 0;

interface Here {
  readonly hash: string;
  readonly origin: string;
  readonly pathname: string;
  readonly search: string;
}

const pathOf = ({ pathname, search, hash }: Here) =>
  `${pathname}${search}${hash}`;

export const pressedLink = (event: MouseEvent, here: Here) => {
  const target = event.target as Partial<Element> | null;
  if (
    event.button !== PRIMARY_BUTTON ||
    event.defaultPrevented ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey ||
    typeof target?.closest !== "function"
  ) {
    return null;
  }
  const link = target.closest<HTMLAnchorElement>(
    "a[data-press-navigate][href]"
  );
  if (
    link === null ||
    (link.target !== "" && link.target !== "_self") ||
    link.hasAttribute("download") ||
    link.origin !== here.origin
  ) {
    return null;
  }
  const href = pathOf(link);
  return href === pathOf(here) ? null : { href, link };
};
