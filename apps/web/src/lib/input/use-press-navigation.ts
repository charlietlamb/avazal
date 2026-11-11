import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { closestAt } from "@/lib/input/plain-click";
import { pressedLink } from "@/lib/input/press-navigation";
import { isDraggableLink } from "@/panes/drag/drag-source";

export function usePressNavigation() {
  const router = useRouter();
  useEffect(() => {
    let pressed: HTMLAnchorElement | null = null;
    const press = (event: MouseEvent) => {
      const found =
        router.history._getBlockers().length === 0
          ? pressedLink(event, window.location)
          : null;
      /* Links inside a split pane belong to that pane's router; its own Link handles them. */
      if (found?.link.closest("[data-pane-surface]")) {
        pressed = null;
        return;
      }
      /* Hover already preloaded the route, so waiting for the click costs little. */
      if (found !== null && isDraggableLink(found.link)) {
        pressed = null;
        return;
      }
      pressed = found?.link ?? null;
      if (found !== null) {
        event.preventDefault();
        router.navigate({ href: found.href }).catch(() => undefined);
      }
    };
    const click = (event: MouseEvent) => {
      if (pressed !== null && closestAt(event.target, "a") === pressed) {
        event.preventDefault();
      }
      pressed = null;
    };
    document.addEventListener("mousedown", press);
    document.addEventListener("click", click, { capture: true });
    return () => {
      document.removeEventListener("mousedown", press);
      document.removeEventListener("click", click, { capture: true });
    };
  }, [router]);
}
