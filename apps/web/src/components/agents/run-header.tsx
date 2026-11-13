import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { RunView } from "@avazal/schema/agents/runs/run";
import { AgentMark } from "@/components/agents/agent-mark";
import { RunMenu } from "@/components/agents/run-menu";

export function RunHeader({
  onCancel,
  run,
}: {
  readonly onCancel: () => void;
  readonly run: RunView;
}) {
  const detail = [HARNESS_INFO[run.harness].name, run.target?.label]
    .filter((part) => part !== undefined)
    .join(" · ");
  return (
    <header className="flex h-11 shrink-0 items-center gap-2 border-border-subtle border-b pr-2 pl-4">
      <AgentMark harness={run.harness} />
      <h2 className="min-w-0 truncate font-semibold text-ink text-label">
        {run.title}
      </h2>
      <span className="shrink-0 text-ink-muted text-xs">{detail}</span>
      <span className="flex-1" />
      <RunMenu onCancel={onCancel} run={run} />
    </header>
  );
}
