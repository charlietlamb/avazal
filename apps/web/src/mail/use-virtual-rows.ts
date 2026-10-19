import { useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { registerRowMounter } from "@/mail/reveal-row";
import {
  initialRows,
  ROW_HEIGHT,
  type RowWindow,
  sameWindow,
  scrollToReveal,
  visibleRows,
} from "@/mail/virtual-rows";

export function useVirtualRows(ids: readonly string[]) {
  const list = useRef<HTMLUListElement>(null);
  const [rows, setRows] = useState<RowWindow>(() => initialRows(ids.length));
  const count = ids.length;
  const latestIds = useRef(ids);

  useLayoutEffect(() => {
    latestIds.current = ids;
  });

  useLayoutEffect(() => {
    const element = list.current;
    const scroller = element?.parentElement;
    if (!(element && scroller)) {
      return;
    }
    const viewport = () => ({
      offset: element.offsetTop,
      scrollTop: scroller.scrollTop,
      height: scroller.clientHeight,
    });
    const update = () => {
      const next = visibleRows({ count, ...viewport() });
      setRows((current) => (sameWindow(current, next) ? current : next));
    };
    update();
    scroller.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(scroller);
    const unregister = registerRowMounter((id) => {
      const index = latestIds.current.indexOf(id);
      if (index === -1) {
        return;
      }
      scroller.scrollTop = scrollToReveal(index, viewport());
      flushSync(update);
    });
    return () => {
      scroller.removeEventListener("scroll", update);
      observer.disconnect();
      unregister();
    };
  }, [count]);

  const start = Math.min(rows.start, count);
  const end = Math.min(rows.end, count);
  return {
    list,
    start,
    end,
    padding: {
      paddingTop: start * ROW_HEIGHT,
      paddingBottom: (count - end) * ROW_HEIGHT,
    },
  };
}
