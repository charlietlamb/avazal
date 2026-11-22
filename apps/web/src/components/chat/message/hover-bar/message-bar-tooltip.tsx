import { Kbd } from "@avazal/ui/components/kbd";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/overlays/tooltip";
import type { ReactElement } from "react";

export function MessageBarTooltip({
  children,
  disabled,
  hint,
  label,
  shortcut,
}: {
  readonly children: ReactElement;
  readonly disabled?: boolean;
  readonly hint?: string;
  readonly label: string;
  readonly shortcut?: string;
}) {
  return (
    <Tooltip disabled={disabled}>
      <TooltipTrigger render={children} />
      <TooltipContent>
        {hint === undefined ? (
          label
        ) : (
          <span className="flex flex-col items-start gap-0.5">
            <span>{label}</span>
            <span className="text-2xs text-ink-faint">{hint}</span>
          </span>
        )}
        {shortcut === undefined ? null : <Kbd>{shortcut}</Kbd>}
      </TooltipContent>
    </Tooltip>
  );
}
