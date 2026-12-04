interface DndWindow {
  readonly dndScheduleEnd: Date | null;
  readonly dndScheduleStart: Date | null;
  readonly dndUntil: Date | null;
}

export const dndActiveUntil = (row: DndWindow, now: Date): Date | null => {
  const { dndScheduleStart: start, dndScheduleEnd: end } = row;
  const snoozed =
    row.dndUntil !== null && now < row.dndUntil ? row.dndUntil : null;
  if (
    start !== null &&
    end !== null &&
    start < end &&
    now < end &&
    start <= (snoozed ?? now) &&
    (snoozed === null || snoozed < end)
  ) {
    return end;
  }
  return snoozed;
};
