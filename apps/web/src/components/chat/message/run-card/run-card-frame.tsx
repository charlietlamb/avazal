import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { HarnessId, Target } from "@avazal/schema/agents/runs/harness";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps, ReactNode } from "react";
import { AgentMark } from "@/components/agents/agent-mark";
import { RunCardOpen } from "@/components/chat/message/run-card/run-card-open";

export function RunCardFrame({
  children,
  harness,
  line,
  opens,
  status,
  target,
  trailing,
  ...props
}: ComponentProps<"div"> & {
  readonly harness: HarnessId;
  readonly line: ReactNode;
  readonly opens?: AgentRunId;
  readonly status: ReactNode;
  readonly target: Target | null;
  readonly trailing?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "relative mt-2 flex max-w-xl flex-col rounded-md bg-fill-card text-xs ring-1 ring-border ring-inset",
        opens !== undefined &&
          "transition-[box-shadow,background-color] hover:bg-alpha-4 hover:ring-line-strong"
      )}
      {...props}
    >
      {opens === undefined ? null : <RunCardOpen run={opens} />}
      <div className="flex h-9 min-w-0 items-center gap-2 px-3">
        <AgentMark harness={harness} />
        <span className="shrink-0 font-medium text-ink-secondary leading-4">
          {HARNESS_INFO[harness].name}
        </span>
        {target === null ? null : (
          <span className="max-w-32 shrink-0 truncate text-ink-subtle">
            {target.label}
          </span>
        )}
        <span className="min-w-0 flex-1 truncate">{line}</span>
        {status}
        {trailing === undefined ? null : (
          <span className="-mr-1.5 flex shrink-0">{trailing}</span>
        )}
      </div>
      <div className="flex flex-col gap-2 pr-3 pb-2.5 pl-9 empty:hidden">
        {children}
      </div>
    </div>
  );
}
