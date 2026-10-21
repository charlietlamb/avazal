import type {
  Interval,
  Rejection,
  RejectionReason,
  SlotRequest,
  SlotResult,
} from "@avazal/schema/scheduling";
import type { Busy, BusyWeight } from "./busy";
import { intersect, MINUTE, merge, QUARTER, subtract } from "./interval";
import type { SchedulingRules } from "./slot-request";
import { expandWeekly, wholeDays } from "./weekly-range";

export interface FreeSlotInput {
  readonly busy: readonly Busy[];
  readonly now: number;
  readonly request: SlotRequest;
  readonly rules: SchedulingRules;
}

export const blockingWeights = (
  rules: Pick<SchedulingRules, "holds">
): ReadonlySet<BusyWeight> =>
  new Set(rules.holds === "busy" ? ["hard", "hold"] : ["hard"]);

const ranges = (
  busy: readonly Busy[],
  weights: ReadonlySet<BusyWeight>,
  pad = 0
) =>
  busy
    .filter(({ weight }) => weights.has(weight))
    .map(({ interval }) => ({
      start: interval.start - pad,
      end: interval.end + pad,
    }));

const layers = ({
  busy,
  now,
  request,
  rules,
}: FreeSlotInput): [RejectionReason, Interval[]][] => {
  const { window } = request;
  const blocking = blockingWeights(rules);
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
    ["busy", ranges(busy, blocking)],
    [
      "focus",
      request.allowFocus
        ? []
        : [
            ...ranges(busy, new Set(["focus"])),
            ...expandWeekly(rules.focusBlocks, window, rules.timeZone),
          ],
    ],
    ["buffer", ranges(busy, blocking, rules.bufferMinutes * MINUTE)],
  ];
};

const cut = (free: readonly Interval[], duration: number) =>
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
  for (const [reason, blocked] of layers(input)) {
    const hit = intersect(free, merge(blocked));
    rejected.push(...hit.map((interval) => ({ interval, reason })));
    free = subtract(free, hit);
  }
  return {
    slots: cut(free, input.request.durationMinutes * MINUTE),
    rejected: rejected.toSorted((a, b) => a.interval.start - b.interval.start),
  };
};
