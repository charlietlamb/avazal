import { useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";
import { animateLayout } from "@/panes/pane-motion";
import { hasPaneGrid, openViewablePane } from "@/panes/pane-store";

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
