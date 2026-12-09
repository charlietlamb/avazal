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
  formatAgo,
  formatCount,
  formatShare,
  type StaffPerson,
} from "@/staff/staff-metrics";

type Column = DataColumn<StaffPerson>;

const number = numberColumn<StaffPerson>;

const columnsAt = (now: number) =>
  ({
    name: {
      id: "name",
      header: "Person",
      cell: (person) => (
        <span className="flex min-w-0 items-center gap-2.5">
          <StaffAvatar id={person.id} image={person.image} name={person.name} />
          <TruncatedText className="font-medium text-ink">
            {person.name}
          </TruncatedText>
        </span>
      ),
    },
    organization: {
      id: "organization",
      header: "Organization",
      width: 200,
      cell: ({ organization }) => (
        <span className="flex min-w-0 items-center gap-2">
          <StaffAvatar
            id={organization.id}
            image={organization.logo}
            name={organization.name}
            size={16}
          />
          <TruncatedText className="text-ink-body">
            {organization.name}
          </TruncatedText>
        </span>
      ),
    },
    accounts: {
      id: "accounts",
      header: "Accounts",
      width: 112,
      cell: ({ accounts }) => <StaffSourceIcons kinds={accounts} />,
    },
    events: number("events", "Events", ({ events }) => formatCount(events), 80),
    inbox: number("inbox", "Inbox done", (person) =>
      formatShare(person.inboxMarkedDone, person.inboxCreated)
    ),
    notifications: number(
      "notifications",
      "Notifications",
      ({ notifications }) => formatCount(notifications),
      104
    ),
    active: number("active", "Last active", ({ lastActiveAt }) =>
      formatAgo(lastActiveAt, now)
    ),
  }) satisfies Record<string, Column>;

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
    <DataTable
      columns={columns.map((id) => all[id])}
      label="People"
      minWidth={columns.length > 5 ? 900 : undefined}
      rowKey={({ id }) => id}
      rowOverlay={(person) => (
        <Link
          aria-label={person.name}
          className="absolute inset-0 rounded-[7px] outline-none"
          params={{ memberId: person.id }}
          to="/staff/people/$memberId"
        />
      )}
      rows={people}
    />
  );
}
