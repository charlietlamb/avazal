import { useEffect, useEffectEvent, useLayoutEffect, useRef } from "react";
import type { StreamVirtualizer } from "@/components/chat/stream/use-stream-virtualizer";

const READER_SCROLLS = ["keydown", "pointerdown", "touchstart", "wheel"];

/* The virtualizer chases a scrollToIndex by index, not key, so an older page prepended mid-jump (landing near the top loads one) would carry it a whole page above the New line. Re-aim at the line's new index until the reader scrolls themselves. */
export function useJumpToLine(
  virtualizer: StreamVirtualizer,
  line: number | null
) {
  const aiming = useRef(false);
  const aimAt = useEffectEvent((index: number) => {
    virtualizer.scrollToIndex(index, { align: "center" });
  });
  useLayoutEffect(() => {
    if (line === null) {
      aiming.current = false;
    } else if (aiming.current) {
      aimAt(line);
    }
  }, [line]);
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
      aimAt(line);
    }
  };
}
