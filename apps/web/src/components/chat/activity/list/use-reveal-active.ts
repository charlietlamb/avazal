import { type RefObject, useEffect } from "react";

/* Keeps the open row in view as J / K step past the edge of a long list; the
   scroll also brings the list end near enough to load the next page. */
export function useRevealActive(
  list: RefObject<HTMLElement | null>,
  activeId: string | null
) {
  useEffect(() => {
    if (activeId !== null) {
      list.current
        ?.querySelector("[data-active]")
        ?.scrollIntoView({ block: "nearest" });
    }
  }, [list, activeId]);
}
