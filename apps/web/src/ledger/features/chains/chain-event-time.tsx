import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/overlays/tooltip";
import { ago } from "@avazal/ui/lib/time/time-label";
import { dayAndTime } from "@/ledger/lib/format-time";

export function ChainEventTime({ at }: { readonly at: string }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <time
            className="shrink-0 text-ink-faint text-xs/4 tabular-nums"
            dateTime={at}
          />
        }
      >
        {ago(new Date(at), new Date())}
      </TooltipTrigger>
      <TooltipContent>{dayAndTime(at)}</TooltipContent>
    </Tooltip>
  );
}
