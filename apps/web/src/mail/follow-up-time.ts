import { DateTime } from "effect";
import { weekday } from "@/mail/mail-time";

const CLOCK = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

export const followUpSendLabel = (sendAt: DateTime.Utc) =>
  `${weekday(sendAt)} ${CLOCK.format(DateTime.toDate(sendAt))}`;

export const followUpNextDay = (sendAt: DateTime.Utc) =>
  DateTime.setPartsUtc(DateTime.add(sendAt, { days: 1 }), {
    hours: 9,
    minutes: 0,
    seconds: 0,
    millis: 0,
  });
