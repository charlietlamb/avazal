const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;

const UNITS = [
  [WEEK, "w"],
  [DAY, "d"],
  [HOUR, "h"],
  [MINUTE, "m"],
] as const;

export const ageOf = (iso: string): string | undefined => {
  const elapsed = Date.now() - new Date(iso).getTime();
  const unit = UNITS.find(([size]) => elapsed >= size);
  return unit === undefined
    ? undefined
    : `${Math.floor(elapsed / unit[0])}${unit[1]}`;
};

export const shortAge = (iso: string): string => ageOf(iso) ?? "now";
