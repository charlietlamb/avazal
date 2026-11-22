import type { RefCallback } from "react";

const cards = new Set<HTMLElement>();
let observer: ResizeObserver | null = null;

const sync = () => {
  const root = document.documentElement.style;
  if (cards.size === 0) {
    root.removeProperty("--composer-height");
    return;
  }
  const reach = Math.max(
    ...[...cards].map(
      (card) => window.innerHeight - card.getBoundingClientRect().top
    )
  );
  root.setProperty("--composer-height", `${Math.max(0, reach)}px`);
};

export const trackComposerHeight: RefCallback<HTMLElement> = (card) => {
  if (card === null) {
    return;
  }
  observer ??= new ResizeObserver(sync);
  cards.add(card);
  observer.observe(card);
  return () => {
    cards.delete(card);
    observer?.unobserve(card);
    sync();
  };
};
