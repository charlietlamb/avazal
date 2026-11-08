import type { Interval } from "@avazal/schema/calendar/scheduling";
import type { ProposedSlot } from "@avazal/schema/mail/ai";
import { covers } from "./interval";

export const takenSlots = (
  slots: readonly ProposedSlot[],
  free: readonly Interval[]
) =>
  slots.filter(
    (slot) =>
      !covers(free, { start: slot.start.getTime(), end: slot.end.getTime() })
  );

const joined = (labels: readonly string[]) =>
  labels.length <= 1
    ? labels.join("")
    : `${labels.slice(0, -1).join(", ")} and ${labels.at(-1)}`;

export const staleReason = (taken: readonly ProposedSlot[]) =>
  `${joined(taken.map((slot) => slot.label))} got booked`;
