import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/overlays/tooltip";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

const SOURCE_MARK = `group/source flex shrink-0 items-center justify-center rounded-tile text-ink-faint outline-none transition-colors hover:bg-alpha-4 ${FOCUS_RING}`;

export function SourceMark({
  children,
  className,
  label,
  onOpen,
  side = "bottom",
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly label: string;
  readonly onOpen: () => void;
  readonly side?: "bottom" | "top";
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        aria-label={label}
        className={cn(SOURCE_MARK, "size-5", className)}
        data-source-mark=""
        onClick={onOpen}
      >
        {children}
      </TooltipTrigger>
      <TooltipContent side={side}>{label}</TooltipContent>
    </Tooltip>
  );
}
