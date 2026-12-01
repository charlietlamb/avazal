import type { Task, TaskSource } from "@avazal/schema/tasks/tasks";
import {
  LaterGlyph,
  OverdueGlyph,
  WeekGlyph,
} from "@avazal/ui/components/table-toolbar/sheet-icons";
import type { ReactNode } from "react";
import { AgentGroupLead } from "@/components/tasks/agents/agent-group-lead";
import { PriorityBars } from "@/components/tasks/cells/priority-bars";
import { claimOf } from "@/tasks/agents/agent-claim";
import { groupFieldOf, parseGroupBy } from "@/tasks/agents/agent-group";
import { priorityLevel } from "@/tasks/cells/priority-level";
import { DUE_WINDOWS, type DueWindow } from "@/tasks/views/due-windows";

const WINDOW_LEADS: Readonly<Record<DueWindow, ReactNode>> = {
  overdue: (
    <span className="flex text-attention">
      <OverdueGlyph />
    </span>
  ),
  week: (
    <span className="flex text-ink-muted">
      <WeekGlyph />
    </span>
  ),
  later: (
    <span className="flex text-ink-faint">
      <LaterGlyph strokeDasharray="2 2" />
    </span>
  ),
};

const isWindow = (key: string): key is DueWindow =>
  Object.hasOwn(WINDOW_LEADS, key);

export const groupLead = (
  source: TaskSource,
  groupBy: string | null,
  key: string | null,
  tasks: readonly Task[]
) => {
  const field = groupFieldOf(source.fields, groupBy);
  if (field?.type._tag === "Agent") {
    return (
      <AgentGroupLead
        claim={
          key === null
            ? null
            : (tasks
                .map((task) => claimOf(task.values[field.id]))
                .find((claim) => claim !== null) ?? null)
        }
        level={parseGroupBy(groupBy).level}
      />
    );
  }
  if (key === null) {
    return null;
  }
  if (groupBy === DUE_WINDOWS) {
    return isWindow(key) ? WINDOW_LEADS[key] : null;
  }
  if (field?.type._tag !== "Choice" || field.type.variant !== "priority") {
    return null;
  }
  return <PriorityBars level={priorityLevel(field.type, key)} />;
};
