import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/tooltip";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

const SOURCE_MARK =
  "group/source flex shrink-0 items-center justify-center rounded-tile text-ink-faint outline-none transition-colors hover:bg-alpha-4 focus-visible:ring-2 focus-visible:ring-ring/30";

export function SourceMark({
  children,
  className,
  label,
  onOpen,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly label: string;
  readonly onOpen: () => void;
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
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  );
}
