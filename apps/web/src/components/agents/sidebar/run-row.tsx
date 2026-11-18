import type { RunView } from "@avazal/schema/agents/runs/run";
import { RingSpinner } from "@avazal/ui/components/feedback/ring-spinner";
import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { shortAge } from "@avazal/ui/lib/time/time-label";
import { cn } from "@avazal/ui/lib/utils";
import { AgentMark } from "@/components/agents/agent-mark";

const BUSY = new Set(["working", "queued"]);
const MINUTE_MS = 60_000;

const lastUsed = (at: Date, now: Date) =>
  now.getTime() - at.getTime() < MINUTE_MS ? "now" : shortAge(at, now);

export function RunRow({
  active,
  now,
  onSelect,
  run,
}: {
  readonly active: boolean;
  readonly now: Date;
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
        {BUSY.has(run.state) ? (
          <SidebarItem.Slot variant="count">
            <RingSpinner
              className="text-ink-faint"
              size={12}
              strokeWidth={1.6}
            />
          </SidebarItem.Slot>
        ) : (
          <SidebarItem.Slot variant="time">
            {lastUsed(run.updatedAt, now)}
          </SidebarItem.Slot>
        )}
      </SidebarItem.Button>
    </SidebarItem>
  );
}
