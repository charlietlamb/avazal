import type {
  StaffOrganization,
  StaffSource,
} from "@avazal/schema/staff/metrics";
import type { DataColumn } from "@avazal/ui/components/tables/data-table";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { numberColumn } from "@/staff/components/staff-number-column";
import { SOURCE_KIND } from "@/staff/components/staff-source-icons";
import { StaffTable } from "@/staff/components/staff-table";
import {
  EMPTY_VALUE,
  formatCount,
  formatShare,
  sumCounts,
} from "@/staff/staff-metrics";

interface SourceRow {
  readonly kind: StaffSource;
  readonly label: string;
  readonly organizations: string;
  readonly watching: string;
}

const SOURCES = [
  {
    kind: "slack",
    label: "Slack",
    unit: "channels",
    targets: ({ channels }: StaffOrganization) => channels,
  },
  {
    kind: "github_app",
    label: "GitHub",
    unit: "repositories",
    targets: ({ repositories }: StaffOrganization) => repositories,
  },
] as const;

const COLUMNS: readonly DataColumn<SourceRow>[] = [
  {
    id: "source",
    header: "Source",
    cell: ({ kind, label }) => (
      <span className="flex items-center gap-2.5 font-medium text-ink">
        <SourceIcon kind={SOURCE_KIND[kind]} size={14} />
        {label}
      </span>
    ),
  },
  numberColumn<SourceRow>("organizations", "Orgs", (row) => row.organizations),
  numberColumn<SourceRow>("watching", "Watching", (row) => row.watching, 112),
];

const rowsOf = (organizations: readonly StaffOrganization[]) =>
  SOURCES.map(({ kind, label, unit, targets }) => {
    const watching = sumCounts(organizations.map(targets));
    return {
      kind,
      label,
      organizations: formatShare(
        organizations.filter(({ sources }) => sources?.includes(kind)).length,
        organizations.length
      ),
      watching:
        watching === null ? EMPTY_VALUE : `${formatCount(watching)} ${unit}`,
    };
  });

export function StaffSourceTable({
  organizations,
}: {
  readonly organizations: readonly StaffOrganization[];
}) {
  return (
    <StaffTable
      columns={COLUMNS}
      label="Sources"
      minFlexibleWidth={88}
      rowKey={({ kind }) => kind}
      rows={rowsOf(organizations)}
    />
  );
}
