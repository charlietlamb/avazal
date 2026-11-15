import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { RunView } from "@avazal/schema/agents/runs/run";
import type { RunUsage } from "@avazal/schema/agents/runs/transcript";
import { cn } from "@avazal/ui/lib/utils";
import { usageLabel } from "@/agents/run-format";
import { AgentMark } from "@/components/agents/agent-mark";
import { RunMenu } from "@/components/agents/run-menu";
import { PANE_BAR, PaneControls, PaneNav } from "@/panes/frame/pane-header";
import { usePaneHeaderClaim, usePaneId } from "@/panes/pane-context";

export function RunHeader({
  onCancel,
  run,
  usage,
}: {
  readonly onCancel: () => void;
  readonly run: RunView;
  readonly usage: RunUsage;
}) {
  const paneId = usePaneHeaderClaim(usePaneId() !== null);
  const detail = [HARNESS_INFO[run.harness].name, run.target?.label]
    .filter((part) => part !== undefined)
    .join(" · ");
  return (
    <header
      className={cn(
        "flex h-11 shrink-0 items-center gap-2 border-border-subtle border-b pr-2 pl-4",
        paneId !== null && PANE_BAR
      )}
      data-pane-drag={paneId ?? undefined}
    >
      {paneId === null ? null : <PaneNav />}
      <AgentMark harness={run.harness} />
      <h2
        className="min-w-0 truncate font-semibold text-ink text-label"
        data-pane-title={paneId === null ? undefined : ""}
      >
        {run.title}
      </h2>
      <span className="min-w-0 shrink truncate text-ink-muted text-xs">
        {detail}
      </span>
      <span className="flex-1" />
      <span
        className="shrink-0 text-ink-muted text-xs tabular-nums"
        data-usage=""
      >
        {usageLabel(usage)}
      </span>
      <RunMenu onCancel={onCancel} run={run} />
      {paneId === null ? null : <PaneControls id={paneId} />}
    </header>
  );
}
