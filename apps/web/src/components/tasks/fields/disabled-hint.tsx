import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/overlays/tooltip";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function DisabledHint({
  children,
  className,
  reason,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly reason: string | null;
}) {
  if (reason === null) {
    return children;
  }
  return (
    <Tooltip>
      <TooltipTrigger
        render={<div className={cn("flex min-w-0", className)} />}
      >
        {children}
      </TooltipTrigger>
      <TooltipContent side="right">{reason}</TooltipContent>
    </Tooltip>
  );
}
