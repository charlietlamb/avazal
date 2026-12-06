const DAY = 86_400_000;

const clock = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  hourCycle: "h23",
  minute: "2-digit",
});

const day = new Intl.DateTimeFormat("en-US", {
  day: "numeric",
  month: "short",
});

const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "short" });

const longWeekday = new Intl.DateTimeFormat("en-GB", { weekday: "long" });

const WEEK = 7;

const fullDay = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
});

const startOfDay = (time: number) => {
  const date = new Date(time);
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate()
  ).getTime();
};

const daysAgo = (iso: string) =>
  Math.round((startOfDay(Date.now()) - startOfDay(Date.parse(iso))) / DAY);

export const clockTime = (iso: string): string => clock.format(new Date(iso));

export const dayLabel = (iso: string): string =>
  daysAgo(iso) === 0 ? "Today" : day.format(new Date(iso));

export const dayAndTime = (iso: string): string =>
  `${dayLabel(iso)} at ${clockTime(iso)}`;

export const lastSeen = (iso: string): string =>
  daysAgo(iso) === 0 ? clockTime(iso) : weekday.format(new Date(iso));

export const relativeDayLabel = (iso: string): string => {
  const days = daysAgo(iso);
  if (days === 0) {
    return "Today";
  }
  if (days === 1) {
    return "Yesterday";
  }
  return (days < WEEK ? longWeekday : fullDay).format(new Date(iso));
};
