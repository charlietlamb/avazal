import type { RunView } from "@avazal/schema/agents/runs/run";
import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { shortAge } from "@avazal/ui/lib/time/time-label";
import { cn } from "@avazal/ui/lib/utils";
import { AgentMark } from "@/components/agents/agent-mark";
import { isMarked, RunStateMark } from "@/components/agents/run-state-mark";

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
  return (
    <SidebarItem>
      <SidebarItem.Button
        active={active}
        aria-current={active ? "true" : undefined}
        className={cn(
          "h-7",
          run.state === "needs_input" && "font-semibold text-ink"
        )}
        data-run={run.id}
        onClick={() => onSelect(run.id)}
      >
        <AgentMark harness={run.harness} />
        <SidebarItem.Label>{run.title}</SidebarItem.Label>
        <span className="flex w-8 shrink-0 items-center justify-end">
          {isMarked(run.state) ? (
            <>
              <RunStateMark state={run.state} />
              {run.state === "failed" ? (
                <span className="sr-only">Failed</span>
              ) : null}
            </>
          ) : (
            <SidebarItem.Slot variant="time">
              {lastUsed(run.updatedAt, now)}
            </SidebarItem.Slot>
          )}
        </span>
      </SidebarItem.Button>
    </SidebarItem>
  );
}
