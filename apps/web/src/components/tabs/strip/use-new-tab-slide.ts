import { type RefObject, useLayoutEffect, useRef } from "react";

const SLIDE: KeyframeAnimationOptions = {
  duration: 200,
  easing: "cubic-bezier(0.23, 1, 0.32, 1)",
  composite: "add",
};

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
    const left = button.offsetLeft;
    last.current = { incoming, left };
    if (
      previous === null ||
      previous.incoming === incoming ||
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
      SLIDE
    );
  });
}
