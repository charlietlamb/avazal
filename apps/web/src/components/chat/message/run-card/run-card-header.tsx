import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { HarnessId, Target } from "@avazal/schema/agents/runs/harness";
import type { ReactNode } from "react";
import { AgentMark } from "@/components/agents/agent-mark";

export function RunCardHeader({
  harness,
  status,
  target,
}: {
  readonly harness: HarnessId;
  readonly status: ReactNode;
  readonly target: Target | null;
}) {
  return (
    <div className="flex h-9 shrink-0 items-center gap-1.5 px-3">
      <AgentMark harness={harness} />
      <span className="font-medium text-ink-secondary leading-4">
        {HARNESS_INFO[harness].name}
      </span>
      {target === null ? null : (
        <span className="min-w-0 truncate text-ink-subtle">{target.label}</span>
      )}
      {status}
    </div>
  );
}
