const WINDOW = 20;
const MINIMUM = 3;

/* Latencies arrive oldest first; only the latest WINDOW replies count. */
export const typicalReplyHours = (latencyMinutes: readonly number[]) => {
  const recent = latencyMinutes.slice(-WINDOW).toSorted((a, b) => a - b);
  if (recent.length < MINIMUM) {
    return null;
  }
  const middle = Math.floor(recent.length / 2);
  const median =
    recent.length % 2 === 0
      ? ((recent[middle - 1] ?? 0) + (recent[middle] ?? 0)) / 2
      : (recent[middle] ?? 0);
  return Math.round((median / 60) * 10) / 10;
};
