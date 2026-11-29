import { useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";
import { animateLayout } from "@/panes/pane-motion";
import { hasPaneGrid, openViewablePane } from "@/panes/pane-store";
import type { Viewable } from "@/viewables/viewables";

/* Paper V5: a viewable opens in the split pane beside where it was clicked;
   without a pane grid its own page takes the card instead. */
export function useOpenViewable() {
  const navigate = useNavigate();
  return useCallback(
    (viewable: Viewable, origin: Element | null) => {
      if (hasPaneGrid()) {
        animateLayout(() => openViewablePane(viewable.href, origin));
        return;
      }
      navigate({ href: viewable.href }).catch(() => undefined);
    },
    [navigate]
  );
}
