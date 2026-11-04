import { useVirtualizer, type Virtualizer } from "@tanstack/react-virtual";
import type { RefObject } from "react";

const ESTIMATED_ROW_PX = 56;
const OVERSCAN = 8;

export type StreamVirtualizer = Virtualizer<HTMLDivElement, Element>;

export function useStreamVirtualizer({
  anchorTo,
  keys,
  scroller,
}: {
  readonly anchorTo?: "end";
  readonly keys: readonly string[];
  readonly scroller: RefObject<HTMLDivElement | null>;
}): StreamVirtualizer {
  return useVirtualizer({
    anchorTo,
    count: keys.length,
    estimateSize: () => ESTIMATED_ROW_PX,
    getItemKey: (index) => keys[index] ?? index,
    getScrollElement: () => scroller.current,
    overscan: OVERSCAN,
  });
}
