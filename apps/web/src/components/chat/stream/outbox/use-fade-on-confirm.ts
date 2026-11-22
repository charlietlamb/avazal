import { motionTiming } from "@avazal/ui/lib/motion";
import { useLayoutEffect, useRef } from "react";

const CONFIRMED_BODY = "[data-message-content] > :not([data-message-header])";

export function useFadeOnConfirm() {
  const body = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = body.current;
    return () => {
      const row = node?.closest("[data-index]");
      const opacity = node ? getComputedStyle(node).opacity : "1";
      if (!row || opacity === "1") {
        return;
      }
      queueMicrotask(() => {
        for (const part of row.querySelectorAll(CONFIRMED_BODY)) {
          part.animate([{ opacity }, { opacity: 1 }], motionTiming("enter"));
        }
      });
    };
  }, []);
  return body;
}
