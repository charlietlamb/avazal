import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { BOARDS } from "@/ledger/components/shell/dashboard-pages";
import { loadRouteChunks } from "@/lib/load-route-chunks";
import { whenIdle } from "@/lib/when-idle";

export function useWarmBoards() {
  const router = useRouter();
  const client = useQueryClient();
  useEffect(() => {
    let cancel: () => void = () => undefined;
    const unsubscribe = client.getQueryCache().subscribe(() => {
      if (client.isFetching() > 0) {
        return;
      }
      unsubscribe();
      cancel = whenIdle(() => {
        for (const board of BOARDS) {
          loadRouteChunks(router, board.to);
        }
      });
    });
    return () => {
      unsubscribe();
      cancel();
    };
  }, [router, client]);
}
