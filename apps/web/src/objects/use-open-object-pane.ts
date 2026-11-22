import { prefixOf } from "@avazal/schema/refs/object-id";
import { useRouter } from "@tanstack/react-router";
import type { PaneId } from "@/objects/object-pane-search";
import { animateLayout } from "@/panes/pane-motion";
import { hasPaneGrid, openObjectPane } from "@/panes/pane-store";

const FULL_VIEWS = {
  mthr: { to: "/", param: "thread" },
  cevt: { to: "/calendar", param: "event" },
  doc: { to: "/files", param: "document" },
} as const;

/* Emails, events and documents open in a split pane beside the card, like any
   other place. False without a pane grid, so the caller opens its side pane. */
export function useOpenObjectPane() {
  const router = useRouter();
  return (id: PaneId, origin: Element | null = document.activeElement) => {
    if (!hasPaneGrid()) {
      return false;
    }
    const { to, param } = FULL_VIEWS[prefixOf(id) as keyof typeof FULL_VIEWS];
    const { href } = router.buildLocation({
      to,
      search: { [param]: id },
    } as unknown as Parameters<typeof router.buildLocation>[0]);
    animateLayout(() => openObjectPane(href, origin, param));
    return true;
  };
}
