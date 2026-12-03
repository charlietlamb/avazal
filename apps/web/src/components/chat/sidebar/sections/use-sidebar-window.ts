import { observeResize } from "@avazal/ui/lib/state/observe-resize";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  type RefObject,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { SidebarGroup } from "@/chat/sidebar/sidebar-groups";
import {
  entrySize,
  sidebarEntries,
  windowedSections,
} from "@/chat/sidebar/sidebar-window";

const FULL_LIST = 300;
const OVERSCAN = 12;
const INITIAL_HEIGHT_PX = 1200;

const useOffsetIn = (list: RefObject<HTMLDivElement | null>) => {
  const [offset, setOffset] = useState(0);
  useLayoutEffect(() => {
    const element = list.current;
    const parent = element?.offsetParent;
    if (!(element && parent)) {
      return;
    }
    const measure = () => setOffset(element.offsetTop);
    measure();
    return observeResize(parent.children, measure);
  }, [list]);
  return offset;
};

export function useSidebarWindow(
  groups: readonly SidebarGroup[],
  scroller: RefObject<HTMLDivElement | null>
) {
  const list = useRef<HTMLDivElement>(null);
  const margin = useOffsetIn(list);
  const entries = useMemo(() => sidebarEntries(groups), [groups]);
  const virtualizer = useVirtualizer({
    count: entries.length,
    estimateSize: (index) => entrySize(entries[index]),
    getItemKey: (index) => entries[index]?.key ?? index,
    getScrollElement: () => scroller.current,
    initialRect: { height: INITIAL_HEIGHT_PX, width: 0 },
    overscan: entries.length <= FULL_LIST ? entries.length : OVERSCAN,
    scrollMargin: margin,
  });
  const items = virtualizer.getVirtualItems();
  const start = (items[0]?.start ?? margin) - margin;
  const end = (items.at(-1)?.end ?? margin) - margin;
  return {
    after: virtualizer.getTotalSize() - end,
    before: start,
    list,
    sections: windowedSections(
      items.flatMap((item) => {
        const entry = entries[item.index];
        return entry === undefined ? [] : [entry];
      })
    ),
  };
}
