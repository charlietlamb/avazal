import type { Weekday } from "@avazal/schema/calendar/scheduling";
import { WEEK } from "@/triggers/schedule-days";

const DAY = "(?:mon|tues|wednes|thurs|fri|satur|sun)day";
const EVERY = `(?:every|each)\\s+(?:day|weekday|weekend|morning|evening|${DAY})`;
const PLURAL = `(?:on\\s+)?${DAY}s(?:(?:,\\s*|\\s+and\\s+)${DAY}s)*`;
const DAYS = `(?:${EVERY}|daily|weekdays|weekends|${PLURAL})`;
const CLOCK =
  "(?:\\d{1,2}(?::\\d{2})?\\s?(?:am|pm)|\\d{1,2}:\\d{2}|noon|midnight)";
const PHRASE = `\\b${DAYS}(?:\\s+at\\s+${CLOCK})?`;

const TYPED_END = "(?=[,.;:!?]|\\s+(?!at\\b)\\S+\\s)";

export const TYPED_TIME = new RegExp(`${PHRASE}${TYPED_END}`, "gi");

export const WRITTEN_TIME = new RegExp(`${PHRASE}(?=[\\s,.;:!?]|$)`, "gi");

export interface TimeOfPhrase {
  readonly at: string;
  readonly days: readonly Weekday[];
}

const WORK_WEEK = WEEK.slice(0, 5);
const WEEKEND = WEEK.slice(5);
const DAY_WORD = new RegExp(DAY, "gi");
const CLOCK_WORD = new RegExp(`\\bat\\s+(${CLOCK})`, "i");
const DEFAULT_AT = "09:00";
const SPACES = /\s/g;
const CLOCK_PARTS = /^(\d{1,2})(?::(\d{2}))?(am|pm)?$/;

const pad = (value: number) => String(value).padStart(2, "0");

const clockOf = (word: string): string | null => {
  const lower = word.toLowerCase().replace(SPACES, "");
  if (lower === "noon") {
    return "12:00";
  }
  if (lower === "midnight") {
    return "00:00";
  }
  const [, hour = "", minute = "00", half] = CLOCK_PARTS.exec(lower) ?? [];
  const hours = (Number(hour) % 12) + (half === "pm" ? 12 : 0);
  return half === undefined
    ? `${pad(Number(hour))}:${minute}`
    : `${pad(hours)}:${minute}`;
};

const daysOf = (lower: string): readonly Weekday[] => {
  if (lower.includes("weekday")) {
    return WORK_WEEK;
  }
  if (lower.includes("weekend")) {
    return WEEKEND;
  }
  const named = (lower.match(DAY_WORD) ?? []).map(
    (word) => word.toLowerCase() as Weekday
  );
  return named.length === 0 ? WEEK : WEEK.filter((day) => named.includes(day));
};

const impliedAt = (lower: string) => {
  if (lower.includes("evening")) {
    return "18:00";
  }
  return DEFAULT_AT;
};

export const timeOfPhrase = (phrase: string): TimeOfPhrase => {
  const lower = phrase.toLowerCase();
  const clock = CLOCK_WORD.exec(phrase)?.[1];
  return {
    at: (clock === undefined ? null : clockOf(clock)) ?? impliedAt(lower),
    days: daysOf(lower),
  };
};

const sameDays = (days: readonly Weekday[], set: readonly Weekday[]) =>
  days.length === set.length && set.every((day) => days.includes(day));

const capital = (day: Weekday) => `${day[0]?.toUpperCase()}${day.slice(1)}`;

const listed = (words: readonly string[]) =>
  words.length < 2
    ? words.join("")
    : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;

const daysPhrase = (days: readonly Weekday[]) => {
  if (sameDays(days, WEEK)) {
    return "every day";
  }
  if (sameDays(days, WORK_WEEK)) {
    return "every weekday";
  }
  if (sameDays(days, WEEKEND)) {
    return "every weekend";
  }
  return listed(
    WEEK.filter((day) => days.includes(day)).map((day) => `${capital(day)}s`)
  );
};

const clockWords = (at: string) => {
  const [hour = 0, minute = 0] = at.split(":").map(Number);
  const half = hour < 12 ? "AM" : "PM";
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  return minute === 0
    ? `${twelve} ${half}`
    : `${twelve}:${pad(minute)} ${half}`;
};

export const phraseOfTime = ({ at, days }: TimeOfPhrase) =>
  `${daysPhrase(days)} at ${clockWords(at)}`;
