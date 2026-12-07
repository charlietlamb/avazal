import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/overlays/tooltip";
import type { ReactNode } from "react";

export function LockedHint({
  reason,
  children,
}: {
  readonly reason: string | undefined;
  readonly children: ReactNode;
}) {
  if (reason === undefined) {
    return children;
  }
  return (
    <Tooltip>
      <TooltipTrigger render={<div className="flex shrink-0 flex-col" />}>
        {children}
      </TooltipTrigger>
      <TooltipContent side="right">{reason}</TooltipContent>
    </Tooltip>
  );
}
