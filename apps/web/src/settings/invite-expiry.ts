const HOUR_MS = 3_600_000;
const DAY_HOURS = 24;

const relative = new Intl.RelativeTimeFormat("en-US", { numeric: "auto" });

export const inviteExpiry = (expiresAt: Date, now: Date) => {
  const hours = Math.round((expiresAt.getTime() - now.getTime()) / HOUR_MS);
  if (hours <= 0) {
    return "expired";
  }
  return hours < DAY_HOURS
    ? `expires ${relative.format(hours, "hour")}`
    : `expires ${relative.format(Math.round(hours / DAY_HOURS), "day")}`;
};
