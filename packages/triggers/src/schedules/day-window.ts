import { DateTime, Option } from "effect";

export interface DayWindow {
  readonly since: Date;
  readonly until: Date;
}

const zoneOf = (timeZone: string | null) =>
  Option.fromNullable(timeZone).pipe(
    Option.flatMap(DateTime.zoneMakeNamed),
    Option.getOrElse(() => DateTime.zoneMakeOffset(0))
  );

export const dayWindow = (now: Date, timeZone: string | null): DayWindow => {
  const local = DateTime.unsafeMakeZoned(now, { timeZone: zoneOf(timeZone) });
  const midnightOf = (day: DateTime.Zoned) =>
    DateTime.toDateUtc(DateTime.startOf(day, "day"));
  return {
    since: midnightOf(local),
    until: midnightOf(DateTime.add(local, { days: 1 })),
  };
};
