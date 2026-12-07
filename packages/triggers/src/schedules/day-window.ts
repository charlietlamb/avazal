import { DateTime, Option } from "effect";
import { namedZone } from "./schedule";

export interface DayWindow {
  readonly since: Date;
  readonly until: Date;
}

export const dayWindow = (now: Date, timeZone: string | null): DayWindow => {
  const zone = namedZone(timeZone).pipe(
    Option.getOrElse(() => DateTime.zoneMakeOffset(0))
  );
  const local = DateTime.unsafeMakeZoned(now, { timeZone: zone });
  const midnightOf = (day: DateTime.Zoned) =>
    DateTime.toDateUtc(DateTime.startOf(day, "day"));
  return {
    since: midnightOf(local),
    until: midnightOf(DateTime.add(local, { days: 1 })),
  };
};
