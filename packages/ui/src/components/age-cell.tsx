import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/tooltip";
import { useShortAge } from "@avazal/ui/hooks/use-relative-time";
import {
  formatIn,
  localeUsesTwelveHourClock,
} from "@avazal/ui/lib/format-date";

const stampOf = (millis: number) =>
  formatIn(
    millis,
    localeUsesTwelveHourClock() ? "MMM d 'at' hh:mm a" : "d MMM 'at' HH:mm"
  );

export function AgeCell({ at }: { readonly at: number | null }) {
  const age = useShortAge(new Date(at ?? 0));

  return (
    <span className="text-muted-foreground tabular-nums">
      {age === null || at === null ? null : (
        <Tooltip>
          <TooltipTrigger
            className="whitespace-nowrap rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            render={<button type="button" />}
          >
            <time dateTime={new Date(at).toISOString()}>{age} ago</time>
          </TooltipTrigger>
          <TooltipContent>{stampOf(at)}</TooltipContent>
        </Tooltip>
      )}
    </span>
  );
}
