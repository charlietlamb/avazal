import type {
  Interval,
  Rejection,
  RejectionReason,
  SlotRequest,
  SlotResult,
} from "@avazal/schema/calendar/scheduling";
import {
  type Busy,
  type BusyWeight,
  blockingWeights,
  intervalsWeighted,
} from "./busy";
import {
  intersect,
  MINUTE,
  merge,
  padded,
  QUARTER,
  subtract,
} from "./interval";
import type { SchedulingRules } from "./scheduling-rules";
import { expandWeekly, wholeDays } from "./weekly-range";

export interface FreeSlotInput {
  readonly busy: readonly Busy[];
  readonly now: number;
  readonly request: SlotRequest;
  readonly rules: SchedulingRules;
}

const FOCUS: ReadonlySet<BusyWeight> = new Set(["focus"]);

const rejectionLayers = ({
  busy,
  now,
  request,
  rules,
}: FreeSlotInput): [RejectionReason, Interval[]][] => {
  const { window } = request;
  const blocking = intervalsWeighted(busy, blockingWeights(rules.holds));
  return [
    [
      "notice",
      [{ start: window.start, end: now + rules.minimumNoticeMinutes * MINUTE }],
    ],
    [
      "excludedDay",
      wholeDays(
        request.excludedDays,
        window,
        request.theirTimeZone ?? rules.timeZone
      ),
    ],
    [
      "outsideHours",
      subtract(
        [window],
        expandWeekly(rules.workingHours, window, rules.timeZone)
      ),
    ],
    ["busy", blocking],
    [
      "focus",
      request.allowFocus
        ? []
        : [
            ...intervalsWeighted(busy, FOCUS),
            ...expandWeekly(rules.focusBlocks, window, rules.timeZone),
          ],
    ],
    ["buffer", padded(blocking, rules.bufferMinutes * MINUTE)],
  ];
};

const quarterHourSlots = (free: readonly Interval[], duration: number) =>
  free.flatMap((range) => {
    const slots: Interval[] = [];
    for (
      let start = Math.ceil(range.start / QUARTER) * QUARTER;
      start + duration <= range.end;
      start += QUARTER
    ) {
      slots.push({ start, end: start + duration });
    }
    return slots;
  });

export const findFreeSlots = (input: FreeSlotInput): SlotResult => {
  const rejected: Rejection[] = [];
  let free = merge([input.request.window]);
  for (const [reason, blocked] of rejectionLayers(input)) {
    const hit = intersect(free, merge(blocked));
    rejected.push(...hit.map((interval) => ({ interval, reason })));
    free = subtract(free, hit);
  }
  return {
    slots: quarterHourSlots(free, input.request.durationMinutes * MINUTE),
    rejected: rejected.toSorted((a, b) => a.interval.start - b.interval.start),
  };
};
