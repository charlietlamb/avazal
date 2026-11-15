import { elapsed, isLive } from "@avazal/schema/agents/runs/describe";
import type { RunState } from "@avazal/schema/agents/runs/events";
import { useNow } from "@/agents/use-now";

export function useElapsed(state: RunState, from: Date, settledAt: Date) {
  const now = useNow();
  return elapsed(from, isLive(state) ? now : settledAt);
}
