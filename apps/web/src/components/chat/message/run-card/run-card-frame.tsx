import type { HarnessId, Target } from "@avazal/schema/agents/runs/harness";
import type { ComponentProps, ReactNode } from "react";
import { RunCardHeader } from "@/components/chat/message/run-card/run-card-header";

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
      <RunCardHeader harness={harness} status={status} target={target} />
      {children}
      <div className="flex h-8 shrink-0 items-center justify-end gap-1 border-border border-t pr-1.5 pl-2.5">
        {actions}
      </div>
    </div>
  );
}
