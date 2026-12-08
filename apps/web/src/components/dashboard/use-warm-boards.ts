import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { BOARDS } from "@/ledger/components/shell/dashboard-pages";
import { liveKey } from "@/ledger/queries/live-key";
import { loadRouteChunks } from "@/lib/load-route-chunks";
import { whenIdle } from "@/lib/when-idle";

const isNotLive = ({ queryKey }: { readonly queryKey: readonly unknown[] }) =>
  queryKey[1] !== liveKey[1];

export function useWarmBoards() {
  const router = useRouter();
  const client = useQueryClient();
  useEffect(() => {
    let cancel: () => void = () => undefined;
    const unsubscribe = client.getQueryCache().subscribe(() => {
      if (client.isFetching({ predicate: isNotLive }) > 0) {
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
