const DAY = 86_400_000;
const WEEKEND = new Set([0, 6]);

const midnight = (at: Date) =>
  Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate());

const workdayStart = (now: Date, back: number) => {
  let start = midnight(now);
  let remaining = back;
  for (;;) {
    if (!WEEKEND.has(new Date(start).getUTCDay())) {
      if (remaining === 0) {
        return start;
      }
      remaining -= 1;
    }
    start -= DAY;
  }
};

const clockMs = (time: string) => {
  const [hours = 0, minutes = 0] = time.split(":").map(Number);
  return (hours * 60 + minutes) * 60_000;
};

export const workdayAt = (
  now: Date,
  back: number,
  time: string,
  seconds: number
) => {
  const offset = clockMs(time) + seconds * 1000;
  const same = workdayStart(now, back) + offset;
  return new Date(
    same <= now.getTime() ? same : workdayStart(now, back + 1) + offset
  );
};
