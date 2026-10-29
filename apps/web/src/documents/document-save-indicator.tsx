import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/tooltip";
import { CheckIcon, ClockIcon, WarningCircleIcon } from "@phosphor-icons/react";

const NEEDS_ATTENTION = /couldn't|paused|reconnect/i;

export function DocumentSaveIndicator({ status }: { readonly status: string }) {
  let Icon = ClockIcon;
  if (status === "Synced with Slack" || status === "Saved") {
    Icon = CheckIcon;
  }
  if (NEEDS_ATTENTION.test(status)) {
    Icon = WarningCircleIcon;
  }
  return (
    <Tooltip>
      <TooltipTrigger
        aria-label={status}
        className="flex size-7 shrink-0 items-center justify-center rounded-sm text-ink-muted focus-visible:outline-2 focus-visible:outline-ring"
      >
        <Icon aria-hidden="true" className="size-4" />
        <span aria-live="polite" className="sr-only" role="status">
          {status}
        </span>
      </TooltipTrigger>
      <TooltipContent>{status}</TooltipContent>
    </Tooltip>
  );
}
