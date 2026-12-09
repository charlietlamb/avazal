import type { DataColumn } from "@avazal/ui/components/tables/data-table";
import { Link } from "@tanstack/react-router";
import { activityColumns } from "@/staff/components/staff-activity-columns";
import { StaffName } from "@/staff/components/staff-name";
import { StaffSourceIcons } from "@/staff/components/staff-source-icons";
import { StaffTable, staffRowLinkClass } from "@/staff/components/staff-table";
import type { StaffPerson } from "@/staff/staff-metrics";

const columnsAt = (now: number) =>
  ({
    name: {
      id: "name",
      header: "Person",
      cell: ({ id, image, name }) => (
        <Link
          className={staffRowLinkClass}
          params={{ memberId: id }}
          to="/staff/people/$memberId"
        >
          <StaffName id={id} image={image} name={name} />
        </Link>
      ),
    },
    organization: {
      id: "organization",
      header: "Organization",
      width: 168,
      cell: ({ organization }) => (
        <StaffName
          id={organization.id}
          image={organization.logo}
          name={organization.name}
          size={16}
        />
      ),
    },
    accounts: {
      id: "accounts",
      header: "Accounts",
      width: 72,
      cell: ({ accounts }) => <StaffSourceIcons kinds={accounts} />,
    },
    ...activityColumns<StaffPerson>(
      now,
      ({ events }) => events,
      ({ notifications }) => notifications
    ),
  }) satisfies Record<string, DataColumn<StaffPerson>>;

type ColumnId = keyof ReturnType<typeof columnsAt>;

export function StaffPeopleTable({
  people,
  columns,
  now,
}: {
  readonly people: readonly StaffPerson[];
  readonly columns: readonly ColumnId[];
  readonly now: number;
}) {
  const all = columnsAt(now);
  return (
    <StaffTable
      columns={columns.map((id) => all[id])}
      label="People"
      rowKey={({ id }) => id}
      rows={people}
    />
  );
}
