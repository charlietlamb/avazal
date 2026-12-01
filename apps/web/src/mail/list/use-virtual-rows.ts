import { observeResize } from "@avazal/ui/lib/state/observe-resize";
import { useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  initialRows,
  type RowWindow,
  rowOffsets,
  sameWindow,
  scrollToReveal,
  visibleRows,
} from "@/mail/list/virtual-rows";
import { registerRowMounter } from "@/mail/reader/reveal-row";

export function useVirtualRows(
  ids: readonly string[],
  heights: readonly number[],
  inset: number
) {
  const list = useRef<HTMLUListElement>(null);
  const [rows, setRows] = useState<RowWindow>(() => initialRows(ids.length));
  const count = ids.length;
  const offsets = rowOffsets(heights);
  const layout = offsets.join(",");
  const latest = useRef({ ids, offsets });

  useLayoutEffect(() => {
    latest.current = { ids, offsets };
  });

  useLayoutEffect(() => {
    const element = list.current;
    const scroller = element?.parentElement;
    if (!(element && scroller)) {
      return;
    }
    const viewport = () => ({
      offset: element.offsetTop + inset,
      scrollTop: scroller.scrollTop,
      height: scroller.clientHeight,
    });
    const update = () => {
      const next = visibleRows(latest.current.offsets, viewport());
      setRows((current) => (sameWindow(current, next) ? current : next));
    };
    update();
    scroller.addEventListener("scroll", update, { passive: true });
    const stopResize = observeResize([scroller], update);
    const unregister = registerRowMounter((id) => {
      const index = latest.current.ids.indexOf(id);
      if (index === -1) {
        return;
      }
      scroller.scrollTop = scrollToReveal(
        latest.current.offsets,
        index,
        viewport()
      );
      flushSync(update);
    });
    return () => {
      scroller.removeEventListener("scroll", update);
      stopResize();
      unregister();
    };
  }, [count, layout, inset]);

  const start = Math.min(rows.start, count);
  const end = Math.min(rows.end, count);
  return {
    list,
    start,
    end,
    padding: {
      paddingTop: inset + (offsets[start] ?? 0),
      paddingBottom: inset + (offsets[count] ?? 0) - (offsets[end] ?? 0),
    },
  };
}
