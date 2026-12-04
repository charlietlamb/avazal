import {
  TimeZone,
  type Weekday,
  WeeklyRange,
} from "@avazal/schema/calendar/scheduling";
import { plural } from "@avazal/ui/lib/text/plural";
import { Either, Option, ParseResult, Schema } from "effect";

const HOUR = 60;
const DAY_END = 24 * HOUR;
const NEW_RANGE_MINUTES = HOUR;
const FIRST_RANGE = { start: 9 * HOUR, end: 17 * HOUR };

const pad = (value: number) => String(value).padStart(2, "0");

export const minutesToClock = (minutes: number) =>
  `${pad(Math.floor(minutes / HOUR))}:${pad(minutes % HOUR)}`;

export const clockToMinutes = (clock: string) => {
  const [hours = 0, minutes = 0] = clock.split(":").map(Number);
  return hours * HOUR + minutes;
};

const CLOCK = /^(\d{1,2}):?(\d{2})?\s*([ap]m?)?$/i;

export const parseClock = (text: string): number | null => {
  const match = CLOCK.exec(text.trim());
  if (!match) {
    return null;
  }
  const meridiem = match[3]?.toLowerCase();
  const typed = Number(match[1]);
  if (meridiem !== undefined && (typed < 1 || typed > 12)) {
    return null;
  }
  const hours =
    meridiem === undefined
      ? typed
      : (typed % 12) + (meridiem.startsWith("p") ? 12 : 0);
  const minutes = Number(match[2] ?? 0);
  const total = hours * HOUR + minutes;
  return minutes < HOUR && total <= DAY_END ? total : null;
};

export const rangesOn = (ranges: readonly WeeklyRange[], day: Weekday) =>
  ranges
    .map((range, index) => ({ index, range }))
    .filter(({ range }) => range.day === day)
    .sort((a, b) => a.range.start - b.range.start);

export const addRange = (
  ranges: readonly WeeklyRange[],
  day: Weekday
): readonly WeeklyRange[] => {
  const last = rangesOn(ranges, day).at(-1)?.range;
  if (!last) {
    return [...ranges, { day, ...FIRST_RANGE }];
  }
  const start = Math.min(last.end, DAY_END - NEW_RANGE_MINUTES);
  return [
    ...ranges,
    { day, start, end: Math.min(start + NEW_RANGE_MINUTES, DAY_END) },
  ];
};

export const updateRange = (
  ranges: readonly WeeklyRange[],
  index: number,
  change: Partial<Pick<WeeklyRange, "start" | "end">>
): readonly WeeklyRange[] =>
  ranges.map((range, at) => (at === index ? { ...range, ...change } : range));

export const removeRange = (
  ranges: readonly WeeklyRange[],
  index: number
): readonly WeeklyRange[] => ranges.filter((_, at) => at !== index);

const validateRange = Schema.validateEither(WeeklyRange);

export const rangeProblem = (range: WeeklyRange) =>
  Either.getLeft(validateRange(range)).pipe(
    Option.flatMap((error) =>
      Option.fromNullable(ParseResult.ArrayFormatter.formatErrorSync(error)[0])
    ),
    Option.map((issue) => issue.message),
    Option.getOrNull
  );

export const durationLabel = (minutes: number) => {
  if (minutes === 0) {
    return "None";
  }
  if (minutes >= DAY_END && minutes % DAY_END === 0) {
    return plural(minutes / DAY_END, "day");
  }
  const hours = Math.floor(minutes / HOUR);
  const rest = minutes % HOUR;
  if (rest === 0) {
    return plural(hours, "hour");
  }
  return [hours > 0 ? `${hours} hr` : "", `${rest} min`]
    .filter(Boolean)
    .join(" ");
};

export const withValue = (options: readonly number[], value: number) =>
  options.includes(value) ? options : [...options, value].sort((a, b) => a - b);

export const rangesProblem = (ranges: readonly WeeklyRange[]) =>
  ranges.map(rangeProblem).find((problem) => problem !== null) ?? null;

export const preferencesProblem = (preferences: {
  readonly workingHours: readonly WeeklyRange[];
  readonly focusBlocks: readonly WeeklyRange[];
}) => rangesProblem([...preferences.workingHours, ...preferences.focusBlocks]);

export const blocksSummary = (ranges: readonly WeeklyRange[]) => {
  if (ranges.length === 0) {
    return "None";
  }
  return plural(ranges.length, "block");
};

export const WEEK: readonly Weekday[] = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
];

export const DAY_LABELS: Record<Weekday, string> = {
  monday: "Monday",
  tuesday: "Tuesday",
  wednesday: "Wednesday",
  thursday: "Thursday",
  friday: "Friday",
  saturday: "Saturday",
  sunday: "Sunday",
};

export const MEETING_OPTIONS = [15, 20, 30, 45, 60, 90] as const;
export const BUFFER_OPTIONS = [0, 5, 10, 15, 30] as const;
export const NOTICE_OPTIONS = [0, 60, 120, 240, 480, 1440, 2880] as const;

export const timeZoneOptions = (current: TimeZone): readonly TimeZone[] =>
  [...new Set(["UTC", current, ...Intl.supportedValuesOf("timeZone")])]
    .filter(Schema.is(TimeZone))
    .sort((a, b) => a.localeCompare(b));
