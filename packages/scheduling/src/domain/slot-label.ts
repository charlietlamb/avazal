import {
  formatInZone,
  zoneAbbreviation,
} from "@avazal/contracts/time/format-date";

interface Slot {
  readonly end: Date;
  readonly start: Date;
}

const OFFSET_NAME = /^(GMT|UTC)[+-]/;

const britishZoneName = (at: Date, timeZone: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone, timeZoneName: "short" })
    .formatToParts(at)
    .find((part) => part.type === "timeZoneName")?.value ?? timeZone;

const zoneName = (at: Date, timeZone: string) => {
  const american = zoneAbbreviation(at, timeZone);
  return OFFSET_NAME.test(american) ? britishZoneName(at, timeZone) : american;
};

const clock = (at: Date, timeZone: string) =>
  formatInZone(
    at,
    formatInZone(at, "mm", timeZone) === "00" ? "haaa" : "h:mmaaa",
    timeZone
  );

const parts = (at: Date, timeZone: string) => ({
  day: formatInZone(at, "EEE d MMM", timeZone),
  time: `${clock(at, timeZone)} ${zoneName(at, timeZone)}`,
});

export const slotLabel = (
  slot: Slot,
  ownerZone: string,
  theirZone: string | null
) => {
  const owner = parts(slot.start, ownerZone);
  if (theirZone === null || theirZone === ownerZone) {
    return `${owner.day} ${owner.time}`;
  }
  const theirs = parts(slot.start, theirZone);
  const theirDay = theirs.day === owner.day ? "" : `${theirs.day} `;
  return `${owner.day} ${owner.time} / ${theirDay}${theirs.time}`;
};
