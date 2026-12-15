import { StaffAccount, WINDOW_DAYS } from "@avazal/schema/staff/metrics";
import { getRouteApi, Link, notFound } from "@tanstack/react-router";
import { AsideRow } from "@/ledger/components/aside-section/aside-row";
import { AsideSection } from "@/ledger/components/aside-section/aside-section";
import { Panel } from "@/ledger/components/panel/panel";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { StaffAvatar } from "@/staff/components/staff-avatar";
import { StaffDayChart } from "@/staff/components/staff-day-chart";
import { StaffDetail } from "@/staff/components/staff-detail";
import { StaffPageTitle } from "@/staff/components/staff-page-title";
import { SOURCE_KIND } from "@/staff/components/staff-source-icons";
import { StaffStats } from "@/staff/components/staff-stats";
import {
  formatCount,
  formatDate,
  formatRole,
  periodLabel,
  staffPeople,
} from "@/staff/staff-metrics";
import { useStaffUsage } from "@/staff/use-staff-usage";

const route = getRouteApi("/_dashboard/staff/people/$memberId");

const ACCOUNT_LABEL: Readonly<Record<StaffAccount, string>> = {
  slack: "Slack",
  github: "GitHub",
  linear: "Linear",
  email: "Gmail",
};

export function StaffPersonPage() {
  const { memberId } = route.useParams();
  const { usage } = useStaffUsage();
  const person = staffPeople(usage.organizations).find(
    ({ id }) => id === memberId
  );
  if (person === undefined) {
    throw notFound();
  }
  const { organization } = person;
  return (
    <Panel>
      <Panel.Header detail={periodLabel(usage)} title={person.name} />
      <Panel.Split>
        <Panel.Main className="gap-9 pb-10">
          <StaffPageTitle
            detail={person.email}
            id={person.id}
            image={person.image}
            name={person.name}
          />
          <StaffStats
            stats={[
              { label: "Events", value: formatCount(person.events) },
              {
                label: "Inbox done",
                value: formatCount(person.inboxMarkedDone),
                of: formatCount(person.inboxCreated),
              },
              {
                label: "Notifications",
                value: formatCount(person.notifications),
              },
              {
                label: "Active days",
                value: formatCount(person.activeDays),
                of: formatCount(WINDOW_DAYS),
              },
            ]}
          />
          <StaffDayChart days={person.days} start={usage.start} />
        </Panel.Main>
        <Panel.Aside className="gap-6">
          <AsideSection label="Organization">
            <Link
              className="-mx-2 flex h-8 min-w-0 items-center gap-2 rounded-compact px-2 text-label/4.5 outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4"
              params={{ organizationId: organization.id }}
              to="/staff/organizations/$organizationId"
            >
              <StaffAvatar
                id={organization.id}
                image={organization.logo}
                name={organization.name}
                size={16}
              />
              <span className="grow truncate font-medium text-ink">
                {organization.name}
              </span>
              <span className="shrink-0 text-ink-faint">
                {formatRole(person.role)}
              </span>
            </Link>
            <StaffDetail label="Joined">
              {formatDate(person.joinedAt)}
            </StaffDetail>
          </AsideSection>
          <AsideSection label="Linked accounts">
            {StaffAccount.literals.map((account) => (
              <AsideRow
                detail={
                  person.accounts.includes(account) ? "Linked" : "Not linked"
                }
                key={account}
                label={ACCOUNT_LABEL[account]}
                leading={<SourceIcon kind={SOURCE_KIND[account]} size={14} />}
              />
            ))}
          </AsideSection>
        </Panel.Aside>
      </Panel.Split>
    </Panel>
  );
}
