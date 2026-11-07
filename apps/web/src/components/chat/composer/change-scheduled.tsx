import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/overlays/tooltip";
import type { ReactNode } from "react";

export function ChangeScheduled({
  children,
  locked,
}: {
  readonly children: ReactNode;
  readonly locked: boolean;
}) {
  if (!locked) {
    return children;
  }
  return (
    <Tooltip>
      <TooltipTrigger render={<span className="flex" />}>
        {children}
      </TooltipTrigger>
      <TooltipContent>Open in Slack to change this</TooltipContent>
    </Tooltip>
  );
}
