import type { ChatChange } from "@avazal/chat/domain/changes";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { DndStatus } from "../schemas/events/inner-events";
import { epochSecondsToDate } from "./ts";

const snoozeUntil = (status: DndStatus, now: number) => {
  if (status.snooze_enabled === false) {
    return null;
  }
  if (status.snooze_enabled !== true || status.snooze_endtime === undefined) {
    return;
  }
  return status.snooze_endtime > now ? status.snooze_endtime : null;
};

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

export const dndAt = (status: DndStatus, at: Date) => {
  const now = at.getTime() / 1000;
  const schedule = scheduleOf(status);
  const scheduled =
    schedule !== null && schedule.start <= now && now < schedule.end
      ? schedule.end
      : null;
  return { scheduled, snoozed: snoozeUntil(status, now) ?? null };
};

export const dndSeen = (
  memberId: ExternalId,
  status: DndStatus,
  at: Date
): ChatChange => {
  const schedule = scheduleOf(status);
  const snoozed = snoozeUntil(status, at.getTime() / 1000);
  return {
    _tag: "PresenceSeen",
    memberId,
    ...(snoozed === undefined
      ? {}
      : { dndUntil: snoozed === null ? null : epochSecondsToDate(snoozed) }),
    ...(schedule === null && status.dnd_enabled !== false
      ? {}
      : {
          dndSchedule:
            schedule === null
              ? null
              : {
                  start: epochSecondsToDate(schedule.start),
                  end: epochSecondsToDate(schedule.end),
                },
        }),
    at,
  };
};
