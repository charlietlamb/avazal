import {
  measureElement,
  useVirtualizer,
  type VirtualItem,
  type Virtualizer,
} from "@tanstack/react-virtual";
import {
  type RefObject,
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
} from "react";
import { whenIdle } from "@/lib/when-idle";

const ESTIMATED_ROW_PX = 56;
const OVERSCAN = 8;
const NEVER_AT_END = -1;

export type StreamVirtualizer = Virtualizer<HTMLDivElement, Element>;

const viewportHeight = () =>
  typeof window === "undefined" ? 0 : window.innerHeight;

export interface StreamWindow {
  readonly rows: readonly VirtualItem[];
  readonly size: number;
  readonly virtualizer: StreamVirtualizer;
}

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
    initialOffset: () =>
      Math.max(0, keys.length * ESTIMATED_ROW_PX - viewportHeight()),
    initialRect: { height: viewportHeight(), width: 0 },
    overscan: useOverscanAfterPaint(),
    scrollEndThreshold: NEVER_AT_END,
  });
  useRowsAtScrollTop(virtualizer, scroller, keys);
  return {
    rows: virtualizer.getVirtualItems(),
    size: virtualizer.getTotalSize(),
    virtualizer,
  };
}

function useOverscanAfterPaint() {
  const [overscan, setOverscan] = useState(0);
  useEffect(() => whenIdle(() => setOverscan(OVERSCAN)), []);
  return overscan;
}

function useRowsAtScrollTop(
  virtualizer: StreamVirtualizer,
  scroller: RefObject<HTMLDivElement | null>,
  keys: readonly string[]
) {
  const [, rerender] = useReducer((count: number) => count + 1, 0);
  const first = useRef(keys[0]);
  const rendered = virtualizer.scrollOffset;
  useLayoutEffect(() => {
    const previous = first.current;
    first.current = keys[0];
    const prepended =
      previous !== undefined && keys[0] !== previous && keys.includes(previous);
    const element = scroller.current;
    if (
      !prepended ||
      element === null ||
      element.hasAttribute("data-thumb-held") ||
      rendered === null ||
      Math.abs(element.scrollTop - rendered) <= 1
    ) {
      return;
    }
    Object.assign(virtualizer, {
      scrollAdjustments: 0,
      scrollOffset: element.scrollTop,
    });
    rerender();
  });
}

export function useMeasureMountedRows(
  virtualizer: StreamVirtualizer,
  list: RefObject<HTMLElement | null>
) {
  const measured = useRef(new WeakSet<Element>());
  useLayoutEffect(() => {
    for (const row of list.current?.children ?? []) {
      if (!measured.current.has(row)) {
        measured.current.add(row);
        virtualizer.resizeItem(
          virtualizer.indexFromElement(row),
          measureElement(row, undefined, virtualizer)
        );
      }
    }
  });
}
