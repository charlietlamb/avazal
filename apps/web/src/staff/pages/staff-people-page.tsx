import { getRouteApi } from "@tanstack/react-router";
import { Panel } from "@/ledger/components/panel/panel";
import { StaffPeopleTable } from "@/staff/components/staff-people-table";
import { StaffSearchToolbar } from "@/staff/components/staff-search-toolbar";
import {
  formatCount,
  matches,
  periodLabel,
  staffPeople,
} from "@/staff/staff-metrics";
import { useStaffUsage } from "@/staff/use-staff-usage";

const route = getRouteApi("/_dashboard/staff/people/");

export function StaffPeoplePage() {
  const { q } = route.useSearch();
  const { usage, now } = useStaffUsage();
  const people = staffPeople(usage.organizations).filter((person) =>
    matches(q, person.name, person.email, person.organization.name)
  );
  return (
    <Panel>
      <Panel.Header detail={periodLabel(usage)} />
      <StaffSearchToolbar
        count={`${formatCount(people.length)} people`}
        placeholder="Search people"
        q={q}
      />
      <Panel.Main className="pt-2 pb-10">
        <StaffPeopleTable
          columns={[
            "name",
            "organization",
            "accounts",
            "events",
            "inbox",
            "notifications",
            "active",
          ]}
          now={now}
          people={people}
        />
      </Panel.Main>
    </Panel>
  );
}
