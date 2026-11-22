import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { RunState } from "@avazal/schema/agents/runs/events";
import type { RunView } from "@avazal/schema/agents/runs/run";
import { cn } from "@avazal/ui/lib/utils";
import { AgentMark } from "@/components/agents/agent-mark";
import { RunMenu } from "@/components/agents/run-menu";
import { RunStatus } from "@/components/agents/run-status";
import { PaneToggleButton } from "@/components/shell/pane-toggle";
import { usePaneBar } from "@/panes/frame/pane-header";

export function RunHeader({
  onCancel,
  onTogglePane,
  paneOpen,
  run,
  state,
}: {
  readonly onCancel: () => void;
  readonly onTogglePane: () => void;
  readonly paneOpen: boolean;
  readonly run: RunView;
  readonly state: RunState;
}) {
  const bar = usePaneBar();
  const detail = [HARNESS_INFO[run.harness].name, run.target?.label]
    .filter((part) => part !== undefined)
    .join(" · ");
  return (
    <header
      className={cn(
        "flex h-11 shrink-0 items-center gap-2 border-border-subtle border-b pr-2 pl-4",
        bar.className
      )}
      data-pane-drag={bar.id ?? undefined}
    >
      {bar.lead}
      <AgentMark harness={run.harness} />
      <h2
        className="min-w-0 truncate font-semibold text-ink text-title tracking-[-0.014em]"
        data-pane-title={bar.id === null ? undefined : ""}
        title={run.title}
      >
        {run.title}
      </h2>
      <span className="min-w-0 shrink-[100] truncate text-ink-muted text-xs">
        {detail}
      </span>
      <span className="min-w-4 flex-1" />
      <RunStatus
        className="mr-1.5 shrink-[100] text-ink-muted text-xs"
        from={run.createdAt}
        settled="age"
        settledAt={run.updatedAt}
        state={state}
      />
      <RunMenu onCancel={onCancel} run={run} state={state} />
      <PaneToggleButton onToggle={onTogglePane} open={paneOpen} />
      {bar.trail}
    </header>
  );
}
