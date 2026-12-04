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
  const midnight = DateTime.startOf(
    DateTime.unsafeMakeZoned(now, { timeZone: zoneOf(timeZone) }),
    "day"
  );
  return {
    since: DateTime.toDateUtc(midnight),
    until: DateTime.toDateUtc(DateTime.add(midnight, { days: 1 })),
  };
};
