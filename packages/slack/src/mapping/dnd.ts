import type { ChatChange } from "@avazal/chat/domain/changes";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { DndStatus } from "../schemas/events/inner-events";
import { epochSecondsToDate } from "./ts";

const snoozeUntil = (status: DndStatus, now: number): number | null =>
  status.snooze_enabled === true &&
  status.snooze_endtime !== undefined &&
  status.snooze_endtime > now
    ? status.snooze_endtime
    : null;

const scheduleOf = (status: DndStatus) => {
  const start = status.next_dnd_start_ts;
  const end = status.next_dnd_end_ts;
  return status.dnd_enabled === true &&
    start !== undefined &&
    end !== undefined &&
    start < end
    ? { start, end }
    : null;
};

const dndUntil = (status: DndStatus, at: Date): Date | null => {
  const now = at.getTime() / 1000;
  const schedule = scheduleOf(status);
  const scheduled =
    schedule !== null && schedule.start <= now && now < schedule.end
      ? schedule.end
      : null;
  const until = snoozeUntil(status, now) ?? scheduled;
  return until === null ? null : epochSecondsToDate(until);
};

const dndSchedule = (status: DndStatus) => {
  const schedule = scheduleOf(status);
  return schedule === null
    ? null
    : {
        start: epochSecondsToDate(schedule.start),
        end: epochSecondsToDate(schedule.end),
      };
};

export const dndSeen = (
  memberId: ExternalId,
  status: DndStatus,
  at: Date
): ChatChange => ({
  _tag: "PresenceSeen",
  memberId,
  dndUntil: dndUntil(status, at),
  ...(status.dnd_enabled === undefined
    ? {}
    : { dndSchedule: dndSchedule(status) }),
  at,
});
