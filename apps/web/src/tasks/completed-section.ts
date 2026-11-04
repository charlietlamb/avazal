import type { TaskView } from "@avazal/schema/tasks";

/* Completed is collapsed by default, so the saved view records it open rather than collapsed. */
export const COMPLETED_OPEN = "@completed:open";

export const isCompletedOpen = (view: TaskView) =>
  view.collapsed.includes(COMPLETED_OPEN);
