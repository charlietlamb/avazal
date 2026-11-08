import type { DraftTimes, ProposedSlot } from "@avazal/schema/mail/ai";

export interface OfferedSlot {
  readonly slot: ProposedSlot;
  readonly taken: boolean;
}

export const takenLabels = (times: DraftTimes) =>
  new Set(times.taken.map((slot) => slot.label));

export const offeredSlots = (
  times: DraftTimes | null,
  body: string
): readonly OfferedSlot[] => {
  if (times === null) {
    return [];
  }
  const taken = takenLabels(times);
  return times.slots
    .filter((slot) => body.includes(slot.label))
    .map((slot) => ({ slot, taken: taken.has(slot.label) }));
};

export const missingTimes = (times: DraftTimes | null) =>
  times !== null && times.slots.length === 0;
