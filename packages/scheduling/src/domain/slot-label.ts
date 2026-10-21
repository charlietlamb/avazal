interface Slot {
  readonly end: Date;
  readonly start: Date;
}

const OFFSET_NAME = /^(GMT|UTC)[+-]/;

const zoneName = (at: Date, timeZone: string) => {
  const named = (locale: string) =>
    new Intl.DateTimeFormat(locale, { timeZone, timeZoneName: "short" })
      .formatToParts(at)
      .find((part) => part.type === "timeZoneName")?.value ?? timeZone;
  const american = named("en-US");
  return OFFSET_NAME.test(american) ? named("en-GB") : american;
};

const parts = (at: Date, timeZone: string) => {
  const found = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    })
      .formatToParts(at)
      .map((part) => [part.type, part.value])
  );
  const minutes = found.minute === "00" ? "" : `:${found.minute}`;
  return {
    day: `${found.weekday} ${found.day} ${found.month}`,
    time: `${found.hour}${minutes}${String(found.dayPeriod).toLowerCase()} ${zoneName(at, timeZone)}`,
  };
};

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
