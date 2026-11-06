import { useLayoutEffect, useRef } from "react";

const MORE = "data-more";

export function useOverflowFade() {
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLUListElement>(null);
  useLayoutEffect(() => {
    const node = scroller.current;
    const inner = content.current;
    if (node === null || inner === null) {
      return;
    }
    const sync = () =>
      node.toggleAttribute(
        MORE,
        node.scrollLeft + node.clientWidth < node.scrollWidth - 1
      );
    const observer = new ResizeObserver(sync);
    observer.observe(node);
    observer.observe(inner);
    node.addEventListener("scroll", sync, { passive: true });
    sync();
    return () => {
      observer.disconnect();
      node.removeEventListener("scroll", sync);
    };
  }, []);
  return { content, scroller };
}
