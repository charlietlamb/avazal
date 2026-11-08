import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { desktop } from "@/lib/desktop/desktop";
import { LINK_STARTED, refreshOnReturn } from "@/lib/network/refresh-on-return";

export function useRefreshAfterLink() {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (desktop === null) {
      return;
    }
    const onLinkStarted = () =>
      refreshOnReturn({
        refresh: () => {
          queryClient.invalidateQueries().catch(() => undefined);
        },
        schedule: (run, ms) => {
          setTimeout(run, ms);
        },
        target: window,
      });
    window.addEventListener(LINK_STARTED, onLinkStarted);
    return () => window.removeEventListener(LINK_STARTED, onLinkStarted);
  }, [queryClient]);
}
