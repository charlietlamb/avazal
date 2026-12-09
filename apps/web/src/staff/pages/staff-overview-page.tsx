import { Link } from "@tanstack/react-router";
import { Panel } from "@/ledger/components/panel/panel";
import { StaffDayChart } from "@/staff/components/staff-day-chart";
import { StaffOrganizationTable } from "@/staff/components/staff-organization-table";
import { StaffSection } from "@/staff/components/staff-section";
import { StaffSourceTable } from "@/staff/components/staff-source-table";
import { StaffStats } from "@/staff/components/staff-stats";
import {
  activePeople,
  eventsOf,
  formatCount,
  periodLabel,
  staffPeople,
  sumCounts,
  sumDays,
} from "@/staff/staff-metrics";
import { useStaffUsage } from "@/staff/use-staff-usage";

const MOST_ACTIVE = 5;

export function StaffOverviewPage() {
  const { usage, now } = useStaffUsage();
  const { organizations } = usage;
  const people = staffPeople(organizations);
  return (
    <Panel>
      <Panel.Header detail={periodLabel(usage)} />
      <Panel.Main className="gap-9 pb-10">
        <StaffStats
          stats={[
            {
              label: "Organizations",
              value: formatCount(organizations.length),
            },
            {
              label: "People",
              value: formatCount(
                sumCounts(organizations.map((o) => o.members))
              ),
            },
            {
              label: "Active people",
              value: formatCount(activePeople(people)),
              of: formatCount(people.length),
            },
            {
              label: "Events recorded",
              value: formatCount(sumCounts(organizations.map(eventsOf))),
            },
            {
              label: "Inbox items done",
              value: formatCount(
                sumCounts(organizations.map((o) => o.inboxMarkedDone))
              ),
              of: formatCount(
                sumCounts(organizations.map((o) => o.inboxCreated))
              ),
            },
          ]}
        />
        <StaffDayChart
          days={sumDays(organizations.map(({ days }) => days))}
          start={usage.start}
        />
        <div className="grid gap-10 lg:grid-cols-[3fr_2fr]">
          <StaffSection
            action={
              <Link
                className="text-ink-muted text-label/4.5 outline-none hover:text-ink focus-visible:text-ink"
                to="/staff/organizations"
              >
                View all
              </Link>
            }
            title="Most active organizations"
          >
            <StaffOrganizationTable
              columns={["name", "people", "events", "active"]}
              now={now}
              organizations={organizations.slice(0, MOST_ACTIVE)}
            />
          </StaffSection>
          <StaffSection title="Sources">
            <StaffSourceTable organizations={organizations} />
          </StaffSection>
        </div>
      </Panel.Main>
    </Panel>
  );
}
