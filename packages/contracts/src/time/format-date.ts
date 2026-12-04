import { tz, tzName } from "@date-fns/tz";
import { format } from "date-fns";

export const formatInZone = (
  at: Date | number,
  pattern: string,
  timeZone?: string
) =>
  format(at, pattern, {
    in: timeZone === undefined ? undefined : tz(timeZone),
  });

export const serverClock = (at: Date | number) => format(at, "HH:mm");

export const zoneAbbreviation = (at: Date, timeZone: string) =>
  tzName(timeZone, at, "short");
