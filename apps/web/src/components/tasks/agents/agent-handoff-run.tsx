import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { RunStateMark } from "@/components/agents/run-state-mark";
import { AgentHandoffIdentity } from "@/components/tasks/agents/agent-handoff-identity";
import type { ActiveHandoffRun } from "@/tasks/agents/agent-handoff";

export function AgentHandoffRun({ run }: { readonly run: ActiveHandoffRun }) {
  return (
    <div className="flex flex-col gap-2 p-2.5">
      <div className="flex items-center justify-between">
        <span className="font-medium text-ink-muted text-xs">Agent</span>
        <Link
          className={cn(
            buttonVariants({ size: "toolbar" }),
            "rounded-md border-0 bg-ink px-2.5 font-semibold text-panel text-xs tracking-normal shadow-none hover:bg-ink/90"
          )}
          search={{ run: run.id }}
          to="/w/agents"
        >
          Open run
        </Link>
      </div>
      <div className="flex min-w-0 items-center gap-2 py-1">
        <AgentHandoffIdentity choice={run.claim} />
      </div>
      <div className="flex items-center gap-1.5 pb-0.5 text-ink-muted leading-4.5">
        <RunStateMark size={14} state={run.state} />
        Run in progress
      </div>
    </div>
  );
}
