const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

const startOfToday = () => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
};

const today = startOfToday();

export const at = (daysAgo: number, time: string): string => {
  const [hours = 0, minutes = 0] = time.split(":").map(Number);
  return new Date(
    today - daysAgo * DAY + (hours * 60 + minutes) * MINUTE
  ).toISOString();
};

export const minutesAgo = (minutes: number): string =>
  new Date(Date.now() - minutes * MINUTE).toISOString();

export const DAY_MS = DAY;
export const TODAY_MS = today;
