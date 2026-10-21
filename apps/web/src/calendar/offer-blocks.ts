import type { DraftTimes, ProposedSlot } from "@avazal/schema/mail-ai";
import { type LocalDate, localDateTime } from "@avazal/schema/zoned-time";
import { dayWindow, wallPlacement } from "@/calendar/calendar-layout";

export interface OfferBlock {
  readonly height: number;
  readonly slot: ProposedSlot;
  readonly taken: boolean;
  readonly top: number;
}

const takenLabels = (times: DraftTimes) =>
  new Set(times.taken.map((slot) => slot.label));

export const offerBlocks = (
  times: DraftTimes | null,
  day: LocalDate,
  timeZone: string
): OfferBlock[] => {
  if (times === null) {
    return [];
  }
  const window = dayWindow(day, timeZone);
  const taken = takenLabels(times);
  return times.slots
    .filter((slot) => slot.start < window.to && slot.end > window.from)
    .map((slot) => ({
      slot,
      taken: taken.has(slot.label),
      ...wallPlacement(slot.start, slot.end, day, timeZone),
    }));
};

export const offeredDay = (
  times: DraftTimes | null,
  timeZone: string
): LocalDate | undefined => {
  if (times === null) {
    return;
  }
  const taken = takenLabels(times);
  const open = times.slots.find((slot) => !taken.has(slot.label));
  if (open === undefined) {
    return;
  }
  const { year, month, day } = localDateTime(open.start, timeZone);
  return { year, month, day };
};
