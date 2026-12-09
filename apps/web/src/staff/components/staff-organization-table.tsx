import type { StaffOrganization } from "@avazal/schema/staff/metrics";
import type { DataColumn } from "@avazal/ui/components/tables/data-table";
import { Link } from "@tanstack/react-router";
import { activityColumns } from "@/staff/components/staff-activity-columns";
import { StaffName } from "@/staff/components/staff-name";
import { numberColumn } from "@/staff/components/staff-number-column";
import { StaffSourceIcons } from "@/staff/components/staff-source-icons";
import { StaffTable, staffRowLinkClass } from "@/staff/components/staff-table";
import {
  activePeople,
  eventsOf,
  formatCount,
  formatShare,
  notificationsOf,
} from "@/staff/staff-metrics";

const number = numberColumn<StaffOrganization>;

const columnsAt = (now: number, duplicateNames: ReadonlySet<string>) =>
  ({
    name: {
      id: "name",
      header: "Organization",
      cell: ({ id, logo, name }) => (
        <Link
          className={staffRowLinkClass}
          params={{ organizationId: id }}
          to="/staff/organizations/$organizationId"
        >
          <StaffName
            detail={duplicateNames.has(name) ? id.slice(-8) : undefined}
            id={id}
            image={logo}
            name={name}
          />
        </Link>
      ),
    },
    sources: {
      id: "sources",
      header: "Sources",
      width: 56,
      cell: (organization) => <StaffSourceIcons kinds={organization.sources} />,
    },
    people: number(
      "people",
      "People",
      (organization) =>
        formatShare(activePeople(organization.people), organization.members),
      84
    ),
    channels: number("channels", "Channels", ({ channels }) =>
      formatCount(channels)
    ),
    repositories: number("repositories", "Repos", ({ repositories }) =>
      formatCount(repositories)
    ),
    ...activityColumns<StaffOrganization>(now, eventsOf, notificationsOf),
  }) satisfies Record<string, DataColumn<StaffOrganization>>;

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
  const names = new Set<string>();
  const duplicates = new Set<string>();
  for (const { name } of organizations) {
    if (names.has(name)) {
      duplicates.add(name);
    }
    names.add(name);
  }
  const all = columnsAt(now, duplicates);
  return (
    <StaffTable
      columns={columns.map((id) => all[id])}
      label="Organizations"
      rowKey={({ id }) => id}
      rows={organizations}
    />
  );
}
