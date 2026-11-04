const TIME_ZONE_CHECK_MS = 60_000;
let knownTimeZone = { at: Number.NEGATIVE_INFINITY, timeZone: "UTC" };

export const browserTimeZone = () => {
  const now = Date.now();
  if (now - knownTimeZone.at >= TIME_ZONE_CHECK_MS) {
    knownTimeZone = {
      at: now,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    };
  }
  return knownTimeZone.timeZone;
};
