import { FastCheck } from "effect";

export const DST_ZONES = [
  "America/New_York",
  "Europe/London",
  "Europe/Berlin",
  "Australia/Sydney",
  "Australia/Lord_Howe",
] as const;

export const ODD_OFFSET_ZONES = [
  "Asia/Kathmandu",
  "Asia/Kolkata",
  "America/St_Johns",
  "Pacific/Chatham",
  "Pacific/Kiritimati",
  "Pacific/Pago_Pago",
] as const;

export const ZONES = [...DST_ZONES, ...ODD_OFFSET_ZONES, "UTC"] as const;

export const DST_TRANSITIONS_2026 = [
  "2026-03-08T07:00:00Z",
  "2026-11-01T06:00:00Z",
  "2026-03-29T01:00:00Z",
  "2026-10-25T01:00:00Z",
  "2026-04-04T16:00:00Z",
  "2026-10-03T16:00:00Z",
  "2026-04-04T15:00:00Z",
  "2026-10-03T15:30:00Z",
] as const;

const GMT_OFFSET = /GMT([+-])(\d{2}):(\d{2})/;
const MINUTE_MS = 60_000;
const DAY_MINUTES = 24 * 60;

export const zone = FastCheck.constantFrom(...ZONES);

export const unknownZone = FastCheck.constantFrom(
  "",
  "Mars/Olympus_Mons",
  "america/new_york",
  "UTC+5",
  "Europe/London ",
  "../../etc/passwd"
);

export const weekdays = FastCheck.uniqueArray(
  FastCheck.integer({ min: 0, max: 6 }),
  { minLength: 1, maxLength: 7 }
).map((days) => [...days].sort((a, b) => a - b));

export const localTime = FastCheck.record({
  hour: FastCheck.integer({ min: 0, max: 23 }),
  minute: FastCheck.integer({ min: 0, max: 59 }),
}).map(
  ({ hour, minute }) =>
    `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`
);

export const instantNearTransition = FastCheck.tuple(
  FastCheck.constantFrom(...DST_TRANSITIONS_2026),
  FastCheck.integer({ min: -2 * DAY_MINUTES, max: 2 * DAY_MINUTES })
).map(
  ([transition, minutes]) =>
    new Date(Date.parse(transition) + minutes * MINUTE_MS)
);

export const instant2026 = FastCheck.date({
  min: new Date("2026-01-01T00:00:00Z"),
  max: new Date("2026-12-31T23:59:59Z"),
  noInvalidDate: true,
});

export const offsetMinutes = (timeZone: string, at: Date) => {
  const name =
    new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" })
      .formatToParts(at)
      .find((part) => part.type === "timeZoneName")?.value ?? "GMT";
  const match = GMT_OFFSET.exec(name);
  if (match === null) {
    return 0;
  }
  const [, sign, hours, minutes] = match;
  return (sign === "-" ? -1 : 1) * (Number(hours) * 60 + Number(minutes));
};
