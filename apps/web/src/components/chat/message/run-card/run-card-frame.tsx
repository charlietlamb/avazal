import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { HarnessId, Target } from "@avazal/schema/agents/runs/harness";
import type { ComponentProps, ReactNode } from "react";
import { AgentMark } from "@/components/agents/agent-mark";

export function RunCardFrame({
  actions,
  children,
  harness,
  status,
  target,
  ...props
}: ComponentProps<"div"> & {
  readonly actions: ReactNode;
  readonly harness: HarnessId;
  readonly status: ReactNode;
  readonly target: Target | null;
}) {
  return (
    <div
      className="mt-2 flex max-w-xl flex-col rounded-md bg-fill-card text-xs ring-1 ring-border ring-inset"
      {...props}
    >
      <div className="flex h-9 shrink-0 items-center gap-2 px-2.5">
        <AgentMark harness={harness} />
        <span className="font-semibold text-ink text-label leading-4">
          {HARNESS_INFO[harness].name}
        </span>
        {target === null ? null : (
          <span className="min-w-0 truncate font-mono text-2xs text-ink-subtle">
            {target.label}
          </span>
        )}
        {status}
      </div>
      {children}
      <div className="flex h-8 shrink-0 items-center justify-end gap-1 border-border border-t pr-1.5 pl-2.5">
        {actions}
      </div>
    </div>
  );
}
