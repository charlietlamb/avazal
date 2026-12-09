import {
  type StaffDay,
  type StaffMember,
  type StaffOrganization,
  type StaffUsage,
  WINDOW_DAYS,
} from "@avazal/schema/staff/metrics";

export interface StaffPerson extends StaffMember {
  readonly organization: StaffOrganization;
}

type Count = number | null;

export const EMPTY_VALUE = "—";

const COUNT = new Intl.NumberFormat("en-US");

export const formatCount = (value: Count) =>
  value === null ? EMPTY_VALUE : COUNT.format(value);

export const formatShare = (part: Count, whole: Count) =>
  part === null || whole === null || (part === 0 && whole === 0)
    ? EMPTY_VALUE
    : `${COUNT.format(part)} of ${COUNT.format(whole)}`;

const RANGE = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

const DATE = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const DAY = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  timeZone: "UTC",
});

export const formatDate = (date: Date) => DATE.format(date);

export const formatRole = (role: string) =>
  role.charAt(0).toUpperCase() + role.slice(1);

export const periodLabel = ({
  start,
  end,
}: Pick<StaffUsage, "start" | "end">) =>
  `Last ${WINDOW_DAYS} days · ${RANGE.formatRange(start, new Date(end.getTime() - 1))} UTC`;

export const dayLabels = (start: Date) =>
  Array.from({ length: WINDOW_DAYS }, (_, index) =>
    DAY.format(new Date(start.getTime() + index * 86_400_000))
  );

const UNITS = [
  { size: 86_400_000, suffix: "d" },
  { size: 3_600_000, suffix: "h" },
  { size: 60_000, suffix: "m" },
] as const;

export const formatAgo = (date: Date | null, now: number) => {
  if (date === null) {
    return EMPTY_VALUE;
  }
  const elapsed = now - date.getTime();
  const unit = UNITS.find(({ size }) => elapsed >= size);
  return unit
    ? `${Math.floor(elapsed / unit.size)}${unit.suffix} ago`
    : "Just now";
};

export const sumCounts = (values: readonly Count[]): Count =>
  values.reduce<Count>(
    (total, value) => (total === null || value === null ? null : total + value),
    0
  );

export const eventsOf = ({
  messages,
  milestones,
}: Pick<StaffOrganization, "messages" | "milestones">) =>
  sumCounts([messages, milestones]);

export const notificationsOf = ({
  notifications,
  people,
}: Pick<StaffOrganization, "notifications" | "people">) =>
  sumCounts([notifications, ...people.map((person) => person.notifications)]);

export const activePeople = (people: readonly StaffMember[]) =>
  people.filter(({ events }) => (events ?? 0) > 0).length;

export const sumDays = (
  series: readonly (readonly StaffDay[] | null)[]
): readonly StaffDay[] | null =>
  series.reduce<readonly StaffDay[] | null>(
    (total, days) =>
      total === null || days === null
        ? null
        : total.map((day, index) => ({
            slack: day.slack + (days[index]?.slack ?? 0),
            github: day.github + (days[index]?.github ?? 0),
          })),
    Array.from({ length: WINDOW_DAYS }, () => ({ slack: 0, github: 0 }))
  );

export const staffPeople = (
  organizations: readonly StaffOrganization[]
): readonly StaffPerson[] =>
  organizations
    .flatMap((organization) =>
      organization.people.map((person) => ({ ...person, organization }))
    )
    .sort(
      (a, b) =>
        (b.events ?? -1) - (a.events ?? -1) || a.name.localeCompare(b.name)
    );

export const matches = (query: string | undefined, ...fields: string[]) => {
  const needle = query?.trim().toLowerCase();
  return (
    !needle || fields.some((field) => field.toLowerCase().includes(needle))
  );
};
