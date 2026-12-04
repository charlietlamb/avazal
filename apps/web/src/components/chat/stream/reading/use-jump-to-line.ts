import { useEffect, useLayoutEffect, useRef } from "react";
import type { StreamVirtualizer } from "@/components/chat/stream/use-stream-virtualizer";

const READER_SCROLLS = ["keydown", "pointerdown", "touchstart", "wheel"];

export function useJumpToLine(
  virtualizer: StreamVirtualizer,
  line: number | null
) {
  const aiming = useRef(false);
  useLayoutEffect(() => {
    if (line === null) {
      aiming.current = false;
    } else if (aiming.current) {
      virtualizer.scrollToIndex(line, { align: "start" });
    }
  }, [line, virtualizer]);
  useEffect(() => {
    const stop = () => {
      aiming.current = false;
    };
    for (const type of READER_SCROLLS) {
      document.addEventListener(type, stop, { capture: true, passive: true });
    }
    return () => {
      for (const type of READER_SCROLLS) {
        document.removeEventListener(type, stop, { capture: true });
      }
    };
  }, []);
  return () => {
    if (line !== null) {
      aiming.current = true;
      virtualizer.scrollToIndex(line, { align: "start" });
    }
  };
}
