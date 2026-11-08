import type { RouterHistory } from "@tanstack/react-router";
import { useRouter } from "@tanstack/react-router";
import { useSyncExternalStore } from "react";
import { reachAfter } from "@/tabs/store/history-reach";

interface HistoryMoves {
  readonly back: boolean;
  readonly forward: boolean;
}

let reach = 0;
let watched: RouterHistory | null = null;

const watch = (history: RouterHistory) => {
  if (watched === history) {
    return;
  }
  watched = history;
  reach = history.location.state.__TSR_index;
  history.subscribe(({ action, location }) => {
    reach = reachAfter(reach, action.type, location.state.__TSR_index);
  });
};

export function useHistoryMoves(): HistoryMoves {
  const { history } = useRouter();
  watch(history);
  const index = useSyncExternalStore(
    history.subscribe,
    () => history.location.state.__TSR_index,
    () => 0
  );
  return { back: index > 0, forward: index < reach };
}
