import type { RunState } from "@avazal/harnesses/schema/run-state";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { RunView } from "@avazal/schema/agents/runs/run";
import { HeaderBar } from "@avazal/ui/components/header-bar/header-bar";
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
    <HeaderBar
      className={cn("border-border-subtle pr-2", bar.className)}
      data-pane-drag={bar.id ?? undefined}
      size="lg"
    >
      {bar.lead}
      <AgentMark harness={run.harness} />
      <HeaderBar.Title
        className="min-w-0 truncate"
        data-pane-title={bar.id === null ? undefined : ""}
        title={run.title}
      >
        {run.title}
      </HeaderBar.Title>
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
    </HeaderBar>
  );
}
