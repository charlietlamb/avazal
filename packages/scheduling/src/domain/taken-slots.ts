import type { ProposedSlot } from "@avazal/schema/mail-ai";
import type { Interval } from "@avazal/schema/scheduling";

const coveredBy = (slot: ProposedSlot, free: readonly Interval[]) =>
  free.some(
    (interval) =>
      interval.start <= slot.start.getTime() &&
      slot.end.getTime() <= interval.end
  );

export const takenSlots = (
  slots: readonly ProposedSlot[],
  free: readonly Interval[]
) => slots.filter((slot) => !coveredBy(slot, free));

const joined = (labels: readonly string[]) =>
  labels.length <= 1
    ? labels.join("")
    : `${labels.slice(0, -1).join(", ")} and ${labels.at(-1)}`;

export const staleReason = (taken: readonly ProposedSlot[]) =>
  `${joined(taken.map((slot) => slot.label))} got booked`;
