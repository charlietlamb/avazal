import type { TaskSource } from "@avazal/schema/tasks/tasks";
import {
  LaterGlyph,
  OverdueGlyph,
  WeekGlyph,
} from "@avazal/ui/components/table-toolbar/sheet-icons";
import type { ReactNode } from "react";
import { PriorityBars } from "@/components/tasks/cells/priority-bars";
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
  key: string | null
) => {
  if (key === null) {
    return null;
  }
  if (groupBy === DUE_WINDOWS) {
    return isWindow(key) ? WINDOW_LEADS[key] : null;
  }
  const field = source.fields.find((entry) => entry.id === groupBy);
  if (field?.type._tag !== "Choice" || field.type.variant !== "priority") {
    return null;
  }
  return <PriorityBars level={priorityLevel(field.type, key)} />;
};
