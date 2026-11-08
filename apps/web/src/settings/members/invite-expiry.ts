import { differenceInHours, formatDuration } from "date-fns";

const DAY_HOURS = 24;

export const inviteExpiry = (expiresAt: Date, now: Date) => {
  const hours = differenceInHours(expiresAt, now, { roundingMethod: "round" });
  if (hours <= 0) {
    return "expired";
  }
  if (hours < DAY_HOURS) {
    return `expires in ${formatDuration({ hours })}`;
  }
  const days = Math.round(hours / DAY_HOURS);
  return days === 1
    ? "expires tomorrow"
    : `expires in ${formatDuration({ days })}`;
};
