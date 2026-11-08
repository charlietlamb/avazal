import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/overlays/tooltip";
import type { ReactElement } from "react";

export function SidebarNoteTooltip({
  children,
  note,
}: {
  readonly children: ReactElement;
  readonly note: string | undefined;
}) {
  if (note === undefined) {
    return children;
  }
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent align="start" side="right" sideOffset={6}>
        {note}
      </TooltipContent>
    </Tooltip>
  );
}
