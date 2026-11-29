import { motionTiming } from "@avazal/ui/lib/motion";
import { type RefObject, useLayoutEffect, useRef } from "react";

/* The new-tab button slides aside for a tab being dropped in, and back if it isn't.
   Additive, so a slide caught mid-flight carries on from where the button is. */
export function useNewTabSlide(
  strip: RefObject<HTMLElement | null>,
  incoming: boolean
) {
  const last = useRef<{ incoming: boolean; left: number } | null>(null);
  useLayoutEffect(() => {
    const button = strip.current?.querySelector<HTMLElement>("[data-tab-new]");
    if (button === undefined || button === null) {
      return;
    }
    const previous = last.current;
    if (previous === null || previous.incoming === incoming) {
      const frame = requestAnimationFrame(() => {
        last.current = { incoming, left: button.offsetLeft };
      });
      return () => cancelAnimationFrame(frame);
    }
    const left = button.offsetLeft;
    last.current = { incoming, left };
    if (
      previous.left === left ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    button.animate(
      [
        { transform: `translateX(${previous.left - left}px)` },
        { transform: "none" },
      ],
      { ...motionTiming("reveal"), composite: "add" }
    );
  });
}
