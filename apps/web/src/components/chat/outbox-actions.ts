import { cn } from "@avazal/ui/lib/utils";

export const OUTBOX_LINE = "flex items-center gap-2 pt-0.5 text-xs";

const ACTION =
  "rounded-xs font-medium text-xs outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/30 disabled:opacity-50";

export const OUTBOX_PRIMARY_ACTION = cn(ACTION, "text-ink");

export const OUTBOX_SECONDARY_ACTION = cn(ACTION, "text-ink-muted");
