import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { desktop } from "@/lib/desktop/desktop";
import {
  affectsBadge,
  type BadgeParts,
  badgeTotal,
  NO_BADGE_PARTS,
  readBadgeParts,
} from "@/lib/desktop/desktop-badge";

export function useDesktopBadge() {
  const queryClient = useQueryClient();
  useEffect(() => {
    const bridge = desktop;
    if (bridge === null) {
      return;
    }
    let known: BadgeParts = NO_BADGE_PARTS;
    let shown: number | null = null;
    const update = () => {
      known = readBadgeParts(queryClient, known);
      const total = badgeTotal(known);
      if (total !== shown) {
        shown = total;
        bridge.invoke("setBadge", total).catch(() => undefined);
      }
    };
    update();
    return queryClient.getQueryCache().subscribe((event) => {
      if (
        event.type === "updated" &&
        event.action.type === "success" &&
        affectsBadge(event.query.queryKey)
      ) {
        update();
      }
    });
  }, [queryClient]);
}
