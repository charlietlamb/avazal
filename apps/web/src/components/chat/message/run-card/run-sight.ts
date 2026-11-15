import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { createContext, type RefCallback, use } from "react";
import { createStore, useStore } from "@/lib/storage/external-store";

export const createRunSight = () => {
  const hidden = createStore<ReadonlySet<AgentRunId>>(new Set());
  const report = (run: AgentRunId, visible: boolean) => {
    const current = hidden.get();
    if (current.has(run) !== visible) {
      return;
    }
    const next = new Set(current);
    if (visible) {
      next.delete(run);
    } else {
      next.add(run);
    }
    hidden.set(next);
  };
  return { hidden, report };
};

export type RunSight = ReturnType<typeof createRunSight>;

export const RunSightContext = createContext<RunSight | null>(null);

export const useRunHidden = (sight: RunSight, run: AgentRunId) =>
  useStore(sight.hidden, (hidden) => hidden.has(run));

export function useReportSight(run: AgentRunId): RefCallback<HTMLElement> {
  const sight = use(RunSightContext);
  return (element) => {
    if (sight === null || element === null) {
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry !== undefined) {
        sight.report(run, entry.isIntersecting);
      }
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      sight.report(run, false);
    };
  };
}
