import type { StaffOrganization } from "@avazal/schema/staff/metrics";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/overlays/tooltip";
import {
  type DataColumn,
  DataTable,
} from "@avazal/ui/components/tables/data-table";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Panel } from "@/ledger/components/panel/panel";
import {
  formatCount,
  periodLabel,
  STAFF_METRICS,
  totalRow,
} from "@/staff/staff-metrics";
import { staffUsageOptions } from "@/staff/staff-queries";

const TITLE = "Usage";

const COLUMNS: readonly DataColumn<StaffOrganization>[] = [
  {
    id: "name",
    header: <span className="px-3">Organization</span>,
    width: 220,
    cell: ({ name }) => <span className="truncate px-3 text-ink">{name}</span>,
  },
  ...STAFF_METRICS.map(
    ({ key, label, description }): DataColumn<StaffOrganization> => ({
      id: key,
      align: "end",
      header: (
        <Tooltip>
          <TooltipTrigger render={<span className="px-3">{label}</span>} />
          <TooltipContent>{description}</TooltipContent>
        </Tooltip>
      ),
      cell: (organization) => (
        <span className="px-3 text-ink-body tabular-nums">
          {formatCount(organization[key])}
        </span>
      ),
    })
  ),
];

export function StaffPage() {
  const { data } = useSuspenseQuery(staffUsageOptions());
  if (data === "forbidden") {
    return (
      <Panel>
        <Panel.Header title={TITLE} />
        <EmptyState variant="table">
          <EmptyState.Title>Staff only</EmptyState.Title>
        </EmptyState>
      </Panel>
    );
  }
  return (
    <Panel>
      <Panel.Header detail={periodLabel(data)} title={TITLE} />
      <Panel.Main>
        <DataTable
          columns={COLUMNS}
          label="Organizations"
          minWidth={1100}
          rowKey={({ id }) => id}
          rows={[...data.organizations, totalRow(data.organizations)]}
          variant="contained"
        />
      </Panel.Main>
    </Panel>
  );
}
