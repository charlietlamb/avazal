import { type RefObject, useEffect } from "react";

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
