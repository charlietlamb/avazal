import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/overlays/tooltip";
import type { ReactElement, ReactNode } from "react";

const RAIL_WIDTH = 48;
const GAP_PAST_RAIL = 10;
const OPEN_DELAY_MS = 400;

const offsetPastRail = ({
  anchor,
}: {
  readonly anchor: { readonly width: number };
}) => (RAIL_WIDTH - anchor.width) / 2 + GAP_PAST_RAIL;

export function RailFrameTooltip({
  content,
  trigger,
}: {
  readonly content: ReactNode;
  readonly trigger: ReactElement;
}) {
  return (
    <Tooltip>
      <TooltipTrigger delay={OPEN_DELAY_MS} render={trigger} />
      <TooltipContent side="right" sideOffset={offsetPastRail}>
        {content}
      </TooltipContent>
    </Tooltip>
  );
}
