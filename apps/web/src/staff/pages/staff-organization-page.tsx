import { getRouteApi, notFound } from "@tanstack/react-router";
import { AsideRow } from "@/ledger/components/aside-section/aside-row";
import { AsideSection } from "@/ledger/components/aside-section/aside-section";
import { Panel } from "@/ledger/components/panel/panel";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { StaffDayChart } from "@/staff/components/staff-day-chart";
import { StaffDetail } from "@/staff/components/staff-detail";
import { StaffPageTitle } from "@/staff/components/staff-page-title";
import { StaffPeopleTable } from "@/staff/components/staff-people-table";
import { StaffSection } from "@/staff/components/staff-section";
import { SOURCE_KIND } from "@/staff/components/staff-source-icons";
import { StaffStats } from "@/staff/components/staff-stats";
import {
  activePeople,
  eventsOf,
  formatCount,
  formatDate,
  notificationsOf,
  periodLabel,
  staffPeople,
} from "@/staff/staff-metrics";
import { useStaffUsage } from "@/staff/use-staff-usage";

const route = getRouteApi("/_dashboard/staff/organizations/$organizationId");

const SOURCES = [
  { kind: "slack", label: "Slack", unit: "channels", key: "channels" },
  {
    kind: "github_app",
    label: "GitHub",
    unit: "repositories",
    key: "repositories",
  },
] as const;

export function StaffOrganizationPage() {
  const { organizationId } = route.useParams();
  const { usage, now } = useStaffUsage();
  const organization = usage.organizations.find(
    ({ id }) => id === organizationId
  );
  if (organization === undefined) {
    throw notFound();
  }
  const people = staffPeople([organization]);
  const owner = organization.people.find(({ role }) => role === "owner");
  return (
    <Panel>
      <Panel.Header detail={periodLabel(usage)} title={organization.name} />
      <Panel.Split>
        <Panel.Main className="gap-9 pb-10">
          <StaffPageTitle
            id={organization.id}
            image={organization.logo}
            name={organization.name}
          />
          <StaffStats
            stats={[
              {
                label: "Active people",
                value: formatCount(activePeople(organization.people)),
                of: formatCount(organization.members),
              },
              { label: "Events", value: formatCount(eventsOf(organization)) },
              {
                label: "Inbox done",
                value: formatCount(organization.inboxMarkedDone),
                of: formatCount(organization.inboxCreated),
              },
              {
                label: "Notifications",
                value: formatCount(notificationsOf(organization)),
              },
            ]}
          />
          <StaffDayChart days={organization.days} start={usage.start} />
          <StaffSection title="People">
            <StaffPeopleTable
              columns={["name", "events", "inbox", "notifications", "active"]}
              now={now}
              people={people}
            />
          </StaffSection>
        </Panel.Main>
        <Panel.Aside className="gap-6">
          <AsideSection label="Sources">
            {SOURCES.map((source) => {
              const connected = organization.sources?.includes(source.kind);
              const count = organization[source.key];
              return (
                <AsideRow
                  detail={
                    connected
                      ? `${formatCount(count)} ${source.unit}`
                      : "Not connected"
                  }
                  key={source.kind}
                  label={source.label}
                  leading={
                    <SourceIcon kind={SOURCE_KIND[source.kind]} size={14} />
                  }
                />
              );
            })}
          </AsideSection>
          {organization.places && organization.places.length > 0 ? (
            <AsideSection label="Busiest places">
              {organization.places.map((place) => (
                <AsideRow
                  detail={formatCount(place.events)}
                  key={`${place.kind}:${place.name}`}
                  label={place.kind === "slack" ? `#${place.name}` : place.name}
                  leading={
                    <SourceIcon kind={SOURCE_KIND[place.kind]} size={14} />
                  }
                />
              ))}
            </AsideSection>
          ) : null}
          <AsideSection label="Details">
            <StaffDetail label="Created">
              {formatDate(organization.createdAt)}
            </StaffDetail>
            {owner ? (
              <StaffDetail label="Owner">{owner.name}</StaffDetail>
            ) : null}
          </AsideSection>
        </Panel.Aside>
      </Panel.Split>
    </Panel>
  );
}
