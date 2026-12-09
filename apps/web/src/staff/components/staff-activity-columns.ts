import { numberColumn } from "@/staff/components/staff-number-column";
import { formatAgo, formatCount, formatShare } from "@/staff/staff-metrics";

export const activityColumns = <
  Row extends {
    readonly inboxMarkedDone: number | null;
    readonly inboxCreated: number | null;
    readonly lastActiveAt: Date | null;
  },
>(
  now: number,
  events: (row: Row) => number | null,
  notifications: (row: Row) => number | null
) => ({
  events: numberColumn<Row>("events", "Events", (row) =>
    formatCount(events(row))
  ),
  inbox: numberColumn<Row>(
    "inbox",
    "Inbox done",
    (row) => formatShare(row.inboxMarkedDone, row.inboxCreated),
    84
  ),
  notifications: numberColumn<Row>(
    "notifications",
    "Notifications",
    (row) => formatCount(notifications(row)),
    88
  ),
  active: numberColumn<Row>(
    "active",
    "Last active",
    (row) => formatAgo(row.lastActiveAt, now),
    72
  ),
});
