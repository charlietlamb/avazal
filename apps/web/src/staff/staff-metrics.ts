import {
  type StaffMetric,
  type StaffOrganization,
  WINDOW_DAYS,
} from "@avazal/schema/staff/metrics";

export const STAFF_METRICS: readonly {
  readonly key: StaffMetric;
  readonly label: string;
  readonly description: string;
}[] = [
  {
    key: "members",
    label: "Members",
    description: "People in the organization",
  },
  {
    key: "providers",
    label: "Providers",
    description: "Slack and GitHub connected to the shared Ledger",
  },
  {
    key: "active",
    label: "Installs",
    description: "Connections that are installed and working",
  },
  {
    key: "channels",
    label: "Channels",
    description: "Slack channels being recorded",
  },
  {
    key: "repositories",
    label: "Repositories",
    description: "GitHub repositories being recorded",
  },
  {
    key: "messages",
    label: "Messages",
    description: "Slack messages recorded",
  },
  {
    key: "milestones",
    label: "Milestones",
    description: "Pull requests, deploys and other Slack or GitHub milestones",
  },
  {
    key: "inboxCreated",
    label: "Inbox items",
    description: "Shared Inbox items created",
  },
  {
    key: "inboxMarkedDone",
    label: "Done",
    description: "Of those Inbox items, how many are marked done",
  },
  {
    key: "notifications",
    label: "Trigger sends",
    description: "Trigger messages sent to recorded channels",
  },
];

const COUNT = new Intl.NumberFormat("en-US");

export const formatCount = (value: number | null) =>
  value === null ? "—" : COUNT.format(value);

const DAY = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

export const periodLabel = ({
  start,
  end,
}: {
  readonly start: Date;
  readonly end: Date;
}) =>
  `Last ${WINDOW_DAYS} days · ${DAY.formatRange(start, new Date(end.getTime() - 1))} UTC`;

const sum = (values: readonly (number | null)[]) =>
  values.reduce<number | null>(
    (total, value) => (total === null || value === null ? null : total + value),
    0
  );

export const totalRow = (
  organizations: readonly StaffOrganization[]
): StaffOrganization => ({
  id: "total",
  name: "All organizations",
  ...(Object.fromEntries(
    STAFF_METRICS.map(({ key }) => [
      key,
      sum(organizations.map((organization) => organization[key])),
    ])
  ) as Record<StaffMetric, number | null>),
});
