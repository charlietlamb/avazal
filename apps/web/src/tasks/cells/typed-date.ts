import {
  addDays,
  dayOf,
  formatTaskDate,
  parseTaskDate,
} from "@/tasks/cells/task-date";

export interface DateSuggestion {
  readonly detail: string;
  readonly iso: string;
  readonly name: string;
}

const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

const RELATIVE = [
  ["Today", 0],
  ["Tomorrow", 1],
  ["Next week", 7],
] as const;

const IN_UNITS = /^(?:in\s+)?(\d{1,3})\s*(d|days?|w|wks?|weeks?)$/;
const NEXT = /^next\s+/;
const YEAR = /\d{4}/;
const SHOWN = 4;

const matches = (name: string, text: string) =>
  text.length >= 2 && name.toLowerCase().startsWith(text);

const upcoming = (today: string, weekday: number) =>
  addDays(today, (weekday - dayOf(today).getDay() + 7) % 7 || 7);

const weekdaysOf = (text: string, today: string) => {
  const next = NEXT.test(text);
  const word = text.replace(NEXT, "");
  return WEEKDAYS.flatMap((weekday, index) => {
    if (!matches(weekday, word)) {
      return [];
    }
    const iso = upcoming(today, index);
    const following = { iso: addDays(iso, 7), name: `Next ${weekday}` };
    return next ? [following] : [{ iso, name: weekday }, following];
  });
};

const spanOf = (text: string, today: string) => {
  const span = IN_UNITS.exec(text);
  if (!span) {
    return [];
  }
  const count = Number(span[1]);
  const weeks = span[2]?.startsWith("w") ?? false;
  const unit = weeks ? "week" : "day";
  return [
    {
      iso: addDays(today, weeks ? count * 7 : count),
      name: `In ${count} ${unit}${count === 1 ? "" : "s"}`,
    },
  ];
};

const calendarOf = (text: string, today: string) => {
  const year = Number(today.slice(0, 4));
  const iso = parseTaskDate(text, year);
  if (iso === null) {
    return [];
  }
  const rolled =
    iso < today && !YEAR.test(text) ? parseTaskDate(text, year + 1) : iso;
  return rolled === null
    ? []
    : [{ iso: rolled, name: WEEKDAYS[dayOf(rolled).getDay()] ?? "" }];
};

export const dateSuggestions = (
  raw: string,
  today: string
): readonly DateSuggestion[] => {
  const text = raw.trim().toLowerCase().replace(/\s+/g, " ");
  if (text === "") {
    return [];
  }
  const found = [
    ...RELATIVE.filter(([name]) => matches(name, text)).map(([name, days]) => ({
      iso: addDays(today, days),
      name,
    })),
    ...weekdaysOf(text, today),
    ...spanOf(text, today),
    ...calendarOf(text, today),
  ];
  return found
    .filter(
      (option, index) =>
        found.findIndex((other) => other.iso === option.iso) === index
    )
    .slice(0, SHOWN)
    .map((option) => ({
      ...option,
      detail: formatTaskDate(option.iso, today),
    }));
};
