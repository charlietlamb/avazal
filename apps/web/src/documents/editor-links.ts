const OPENABLE = /^(?:https?:|mailto:)/i;

const linkHref = (target: EventTarget | null) => {
  const link = target instanceof Element ? target.closest("a[href]") : null;
  const href = link?.getAttribute("href") ?? "";
  return OPENABLE.test(href) ? href : null;
};

export const openLinkAt = (event: MouseEvent) => {
  const href = linkHref(event.target);
  if (href === null) {
    return false;
  }
  window.open(href, "_blank", "noopener,noreferrer");
  return true;
};
