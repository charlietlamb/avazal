import type { StaffOrganization } from "@avazal/schema/staff/metrics";
import {
  type DataColumn,
  DataTable,
} from "@avazal/ui/components/tables/data-table";
import { Link } from "@tanstack/react-router";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import { StaffAvatar } from "@/staff/components/staff-avatar";
import { numberColumn } from "@/staff/components/staff-number-column";
import { StaffSourceIcons } from "@/staff/components/staff-source-icons";
import {
  activePeople,
  eventsOf,
  formatAgo,
  formatCount,
  formatShare,
  notificationsOf,
} from "@/staff/staff-metrics";

type Column = DataColumn<StaffOrganization>;

const number = numberColumn<StaffOrganization>;

const columnsAt = (now: number) =>
  ({
    name: {
      id: "name",
      header: "Organization",
      cell: (organization) => (
        <span className="flex min-w-0 items-center gap-2.5">
          <StaffAvatar
            id={organization.id}
            image={organization.logo}
            name={organization.name}
          />
          <TruncatedText className="font-medium text-ink">
            {organization.name}
          </TruncatedText>
        </span>
      ),
    },
    sources: {
      id: "sources",
      header: "Sources",
      width: 96,
      cell: (organization) => <StaffSourceIcons kinds={organization.sources} />,
    },
    people: number("people", "People", (organization) =>
      formatShare(activePeople(organization.people), organization.members)
    ),
    channels: number("channels", "Channels", (organization) =>
      formatCount(organization.channels)
    ),
    repositories: number("repositories", "Repos", (organization) =>
      formatCount(organization.repositories)
    ),
    events: number("events", "Events", (organization) =>
      formatCount(eventsOf(organization))
    ),
    inbox: number(
      "inbox",
      "Inbox done",
      (organization) =>
        formatShare(organization.inboxMarkedDone, organization.inboxCreated),
      96
    ),
    notifications: number(
      "notifications",
      "Notifications",
      (organization) => formatCount(notificationsOf(organization)),
      104
    ),
    active: number("active", "Last active", (organization) =>
      formatAgo(organization.lastActiveAt, now)
    ),
  }) satisfies Record<string, Column>;

type ColumnId = keyof ReturnType<typeof columnsAt>;

export const ALL_ORGANIZATION_COLUMNS: readonly ColumnId[] = [
  "name",
  "sources",
  "people",
  "channels",
  "repositories",
  "events",
  "inbox",
  "notifications",
  "active",
];

export function StaffOrganizationTable({
  organizations,
  columns,
  now,
}: {
  readonly organizations: readonly StaffOrganization[];
  readonly columns: readonly ColumnId[];
  readonly now: number;
}) {
  const all = columnsAt(now);
  return (
    <DataTable
      columns={columns.map((id) => all[id])}
      label="Organizations"
      minWidth={columns.length > 4 ? 960 : undefined}
      rowKey={({ id }) => id}
      rowOverlay={(organization) => (
        <Link
          aria-label={organization.name}
          className="absolute inset-0 rounded-[7px] outline-none"
          params={{ organizationId: organization.id }}
          to="/staff/organizations/$organizationId"
        />
      )}
      rows={organizations}
    />
  );
}
