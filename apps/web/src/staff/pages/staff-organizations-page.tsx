import { getRouteApi } from "@tanstack/react-router";
import { Panel } from "@/ledger/components/panel/panel";
import {
  ALL_ORGANIZATION_COLUMNS,
  StaffOrganizationTable,
} from "@/staff/components/staff-organization-table";
import { StaffSearchToolbar } from "@/staff/components/staff-search-toolbar";
import { formatCount, matches, periodLabel } from "@/staff/staff-metrics";
import { useStaffUsage } from "@/staff/use-staff-usage";

const route = getRouteApi("/_dashboard/staff/organizations/");

export function StaffOrganizationsPage() {
  const { q } = route.useSearch();
  const { usage, now } = useStaffUsage();
  const organizations = usage.organizations.filter(({ name }) =>
    matches(q, name)
  );
  return (
    <Panel>
      <Panel.Header detail={periodLabel(usage)} />
      <StaffSearchToolbar
        count={`${formatCount(organizations.length)} organizations`}
        placeholder="Search organizations"
        q={q}
      />
      <Panel.Main className="pt-2 pb-10">
        <StaffOrganizationTable
          columns={ALL_ORGANIZATION_COLUMNS}
          now={now}
          organizations={organizations}
        />
      </Panel.Main>
    </Panel>
  );
}
