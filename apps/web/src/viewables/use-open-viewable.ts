import { useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";
import { animateLayout } from "@/panes/pane-motion";
import { hasPaneGrid, openViewablePane } from "@/panes/pane-store";

/* Paper V5: a viewable opens in the split pane beside where it was clicked;
   without a pane grid its own page takes the card instead. */
export function useOpenViewable() {
  const navigate = useNavigate();
  return useCallback(
    (href: string, origin: Element | null) => {
      if (hasPaneGrid()) {
        animateLayout(() => openViewablePane(href, origin));
        return;
      }
      navigate({ href }).catch(() => undefined);
    },
    [navigate]
  );
}
