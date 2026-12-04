import type { TriggerRun } from "@/ledger/api/contract/trigger";

const DAY = 24 * 60 * 60 * 1000;

const sameDay = (iso: string, reference: Date) =>
  new Date(iso).toDateString() === reference.toDateString();

export const isToday = (iso: string) => sameDay(iso, new Date());

const olderDay = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
});

const dayHeading = (iso: string) => {
  if (isToday(iso)) {
    return "Today";
  }
  return sameDay(iso, new Date(Date.now() - DAY))
    ? "Yesterday"
    : olderDay.format(new Date(iso));
};

export interface RunDay {
  readonly heading: string;
  readonly runs: readonly TriggerRun[];
}

export const groupRunsByDay = (runs: readonly TriggerRun[]): RunDay[] => {
  const byDay = new Map<string, TriggerRun[]>();
  for (const run of runs) {
    const heading = dayHeading(run.at);
    byDay.set(heading, [...(byDay.get(heading) ?? []), run]);
  }
  return [...byDay].map(([heading, grouped]) => ({ heading, runs: grouped }));
};
