import { Kbd } from "@avazal/ui/components/kbd";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/overlays/tooltip";
import type { ReactElement } from "react";

export function MessageBarTooltip({
  children,
  label,
  shortcut,
}: {
  readonly children: ReactElement;
  readonly label: string;
  readonly shortcut?: string;
}) {
  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent>
        {label}
        {shortcut === undefined ? null : <Kbd>{shortcut}</Kbd>}
      </TooltipContent>
    </Tooltip>
  );
}
