import { openOutside } from "@/lib/links/open-outside";

const OPENABLE = /^(?:https?:|mailto:)/i;

const linkHref = (target: EventTarget | null) => {
  const link = target instanceof Element ? target.closest("a[href]") : null;
  const href = link?.getAttribute("href") ?? "";
  return OPENABLE.test(href) ? href : null;
};

export const openHref = (href: string | null) => {
  if (href === null) {
    return false;
  }
  openOutside(href);
  return true;
};

export const openLinkAt = (event: MouseEvent) =>
  openHref(linkHref(event.target));
