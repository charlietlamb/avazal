import {
  useVirtualizer,
  type VirtualItem,
  type Virtualizer,
} from "@tanstack/react-virtual";
import type { RefObject } from "react";

const ESTIMATED_ROW_PX = 56;
const OVERSCAN = 8;

export type StreamVirtualizer = Virtualizer<HTMLDivElement, Element>;

export interface StreamWindow {
  readonly rows: readonly VirtualItem[];
  readonly size: number;
  readonly virtualizer: StreamVirtualizer;
}

/* Rows and size are read here, outside the compiled components, so the React Compiler cannot cache a stale window. */
export function useStreamVirtualizer({
  anchorTo,
  keys,
  scroller,
}: {
  readonly anchorTo?: "end";
  readonly keys: readonly string[];
  readonly scroller: RefObject<HTMLDivElement | null>;
}): StreamWindow {
  const virtualizer = useVirtualizer({
    anchorTo,
    count: keys.length,
    estimateSize: () => ESTIMATED_ROW_PX,
    getItemKey: (index) => keys[index] ?? index,
    getScrollElement: () => scroller.current,
    overscan: OVERSCAN,
  });
  return {
    rows: virtualizer.getVirtualItems(),
    size: virtualizer.getTotalSize(),
    virtualizer,
  };
}
