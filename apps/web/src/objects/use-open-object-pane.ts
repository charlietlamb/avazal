import { useRouter } from "@tanstack/react-router";
import { validateFilesSearch } from "@/documents/files/files-search";
import type { PaneId } from "@/objects/object-pane-search";
import { animateLayout } from "@/panes/pane-motion";
import { hasPaneGrid, openObjectPane } from "@/panes/pane-store";

const buildPaneTarget = (id: PaneId) => {
  if (id.startsWith("mthr_")) {
    return { to: "/w", search: { thread: id }, param: "thread" } as const;
  }
  if (id.startsWith("cevt_")) {
    return {
      to: "/w/calendar",
      search: { event: id },
      param: "event",
    } as const;
  }
  return {
    to: "/w/files",
    search: validateFilesSearch({ document: id }),
    param: "document",
  } as const;
};

export function useOpenObjectPane() {
  const router = useRouter();
  return (id: PaneId, origin: Element | null = document.activeElement) => {
    if (!hasPaneGrid()) {
      return false;
    }
    const { param, ...location } = buildPaneTarget(id);
    const { href } = router.buildLocation(location);
    animateLayout(() => openObjectPane(href, origin, param));
    return true;
  };
}
