import { nextSlots } from "@avazal/schema/ambient/triggers/schedule-slots";
import { ScheduleWhen } from "@avazal/schema/ambient/triggers/trigger";
import { DateTime, Either, Option, Schema } from "effect";
import type { ScheduleValues } from "@/triggers/schedule-days";

const PREVIEW_SLOTS = 3;

const NO_SLOTS: readonly string[] = [];

const NO_DATES: readonly Date[] = [];

const decodeWhen = Schema.decodeUnknownOption(ScheduleWhen);

export const scheduleZone = (
  ownerId: string | null,
  viewerId: string | null,
  browserZone: string
) => (ownerId === null || ownerId === viewerId ? browserZone : null);

const slotLabel = (zone: string) => {
  const format = new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: zone,
  });
  return (slot: Date) => {
    const parts = new Map(
      format.formatToParts(slot).map(({ type, value }) => [type, value])
    );
    const part = (type: Intl.DateTimeFormatPartTypes) => parts.get(type) ?? "";
    return `${part("weekday")} ${part("day")} ${part("month")}, ${part("hour")}:${part("minute")}`;
  };
};

export const nextSlotLabels = (
  { at, days }: Pick<ScheduleValues, "at" | "days">,
  zone: string,
  after: Date
): readonly string[] =>
  Option.all({
    named: DateTime.zoneMakeNamed(zone),
    when: decodeWhen({ _tag: "Schedule", at, days }),
  }).pipe(
    Option.map(({ named, when }) =>
      Either.getOrElse(
        nextSlots(when, named, after, PREVIEW_SLOTS),
        () => NO_DATES
      ).map(slotLabel(zone))
    ),
    Option.getOrElse(() => NO_SLOTS)
  );
