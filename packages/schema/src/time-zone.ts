export const isKnownTimeZone = (zone: string) => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
};

export const isIanaTimeZone = (zone: string) =>
  (zone === "UTC" || zone.includes("/")) && isKnownTimeZone(zone);
