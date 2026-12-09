import type { StaffDay } from "@avazal/schema/staff/metrics";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/overlays/tooltip";
import { cn } from "@avazal/ui/lib/utils";
import { StaffSection } from "@/staff/components/staff-section";
import { dayLabels, formatCount } from "@/staff/staff-metrics";

const SERIES = [
  { key: "github", label: "GitHub", tone: "bg-ink/35" },
  { key: "slack", label: "Slack", tone: "bg-ink/80" },
] as const;

const percent = (value: number, max: number) => `${(value / max) * 100}%`;

function ChartLegend() {
  return (
    <div className="flex items-center gap-4">
      {SERIES.toReversed().map((series) => (
        <span
          className="flex items-center gap-1.5 text-ink-faint text-xs/4"
          key={series.key}
        >
          <span className={cn("size-2 rounded-[2px]", series.tone)} />
          {series.label}
        </span>
      ))}
    </div>
  );
}

export function StaffDayChart({
  days,
  start,
}: {
  readonly days: readonly StaffDay[] | null;
  readonly start: Date;
}) {
  const labels = dayLabels(start);
  const max = Math.max(1, ...(days ?? []).map((day) => day.slack + day.github));
  return (
    <StaffSection action={<ChartLegend />} title="Events per day">
      {days === null ? (
        <p className="flex h-40 items-center justify-center text-ink-faint text-label/4.5">
          Not available for this period
        </p>
      ) : (
        <div className="flex h-40 items-end gap-3">
          {days.map((day, index) => (
            <Tooltip key={labels[index]}>
              <TooltipTrigger
                render={
                  <div className="flex h-full min-w-0 flex-1 flex-col items-stretch gap-2">
                    <div className="flex grow flex-col justify-end gap-px">
                      {SERIES.map((series) =>
                        day[series.key] > 0 ? (
                          <div
                            className={cn("rounded-[2px]", series.tone)}
                            key={series.key}
                            style={{ height: percent(day[series.key], max) }}
                          />
                        ) : null
                      )}
                    </div>
                    <span className="text-center text-ink-faint text-xs/4">
                      {labels[index]}
                    </span>
                  </div>
                }
              />
              <TooltipContent>
                {`${labels[index]} · Slack ${formatCount(day.slack)} · GitHub ${formatCount(day.github)}`}
              </TooltipContent>
            </Tooltip>
          ))}
        </div>
      )}
    </StaffSection>
  );
}
