import { formatInZone } from "@avazal/contracts/time/format-date";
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

const slotLabel = (zone: string) => (slot: Date) =>
  formatInZone(slot, "EEE d MMM, h:mm a", zone);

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
