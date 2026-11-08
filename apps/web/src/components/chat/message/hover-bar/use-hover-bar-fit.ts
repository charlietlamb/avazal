import { useCallback, useState } from "react";
import { barDrop, isNarrowRow } from "@/chat/commands/hover-bar-fit";

const SCROLLS = new Set(["auto", "scroll"]);

const scrollerOf = (node: HTMLElement) => {
  for (let parent = node.parentElement; parent; parent = parent.parentElement) {
    if (SCROLLS.has(getComputedStyle(parent).overflowY)) {
      return parent;
    }
  }
  return null;
};

export function useHoverBarFit() {
  const [narrow, setNarrow] = useState(false);
  const measure = useCallback((bar: HTMLElement | null) => {
    if (bar === null) {
      return;
    }
    const row = bar.closest<HTMLElement>("[data-message]");
    setNarrow(row !== null && isNarrowRow(row.clientWidth));
    const scroller = scrollerOf(bar);
    if (scroller === null) {
      return;
    }
    const drop = barDrop(
      bar.getBoundingClientRect().top,
      scroller.getBoundingClientRect().top
    );
    bar.style.translate = drop === 0 ? "" : `0 ${drop}px`;
  }, []);
  return { measure, narrow };
}
