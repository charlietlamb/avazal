import { Fragment } from "react";
import { useNow } from "@/agents/use-now";
import type { ScheduleValues } from "@/triggers/schedule-days";
import { nextSlotLabels } from "@/triggers/schedule-zone";

export function NextSlots({
  schedule,
  zone,
}: {
  readonly schedule: Pick<ScheduleValues, "at" | "days">;
  readonly zone: string;
}) {
  const slots = nextSlotLabels(schedule, zone, useNow());
  if (slots.length === 0) {
    return null;
  }
  return (
    <p
      className="flex w-160 max-w-full shrink-0 flex-wrap items-center gap-x-2 px-3.5 text-xs leading-4"
      data-design="trigger-next-slots"
    >
      <span className="pr-1 text-ink-faint">Next</span>
      {slots.map((slot, index) => (
        <Fragment key={slot}>
          {index === 0 ? null : (
            <span aria-hidden className="text-ink-faint">
              ·
            </span>
          )}
          <span className="text-ink-muted tabular-nums">{slot}</span>
        </Fragment>
      ))}
    </p>
  );
}
