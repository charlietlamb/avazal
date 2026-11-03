import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { cn } from "@avazal/ui/lib/utils";

export const FILE_ROW = cn(
  "flex h-7 w-full items-center gap-1.5 rounded-sm pr-2 text-left text-ink-secondary text-label outline-none hover:bg-alpha-4",
  FOCUS_RING
);
