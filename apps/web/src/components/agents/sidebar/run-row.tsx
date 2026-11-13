import type { RunView } from "@avazal/schema/agents/runs/run";
import { RingSpinner } from "@avazal/ui/components/feedback/ring-spinner";
import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { cn } from "@avazal/ui/lib/utils";
import { AgentMark } from "@/components/agents/agent-mark";

const BUSY = new Set(["working", "queued"]);

export function RunRow({
  active,
  onSelect,
  run,
}: {
  readonly active: boolean;
  readonly onSelect: (id: RunView["id"]) => void;
  readonly run: RunView;
}) {
  const needsYou = run.state === "needs_input";
  return (
    <SidebarItem>
      <SidebarItem.Button
        active={active}
        aria-current={active ? "true" : undefined}
        className={cn("h-6.5", needsYou && "font-semibold text-ink")}
        data-run={run.id}
        onClick={() => onSelect(run.id)}
      >
        <AgentMark harness={run.harness} />
        <SidebarItem.Label>{run.title}</SidebarItem.Label>
        <SidebarItem.Slot variant="count">
          {BUSY.has(run.state) ? (
            <RingSpinner
              className="text-ink-faint"
              size={12}
              strokeWidth={1.6}
            />
          ) : null}
        </SidebarItem.Slot>
      </SidebarItem.Button>
    </SidebarItem>
  );
}
