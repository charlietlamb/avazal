import { isStaff } from "@avazal/schema/staff/metrics";
import { SettingsFrame } from "@avazal/ui/components/settings-frame/settings-frame";
import { useQuery } from "@tanstack/react-query";
import { STAFF_PAGES } from "@/ledger/components/shell/dashboard-pages";
import { NavLink } from "@/ledger/components/shell/nav-link";
import { useSessionUser } from "@/lib/auth/auth-session-actions";
import { StaffAvatar } from "@/staff/components/staff-avatar";
import { staffUsageOptions } from "@/staff/staff-queries";

const EXACT = { exact: true, includeSearch: false } as const;
const SIDEBAR_ORGANIZATIONS = 5;

function StaffNavGroup() {
  const { data } = useQuery(staffUsageOptions());
  const organizations =
    data && data !== "forbidden"
      ? data.organizations.slice(0, SIDEBAR_ORGANIZATIONS)
      : [];
  const { overview, organizations: list, people } = STAFF_PAGES;
  return (
    <SettingsFrame.NavGroup label="Staff">
      <NavLink activeOptions={EXACT} glyph={overview.glyph} to={overview.to}>
        {overview.label}
      </NavLink>
      <NavLink activeOptions={EXACT} glyph={list.glyph} to={list.to}>
        {list.label}
      </NavLink>
      {organizations.map((organization) => (
        <NavLink
          className="pl-8"
          key={organization.id}
          leading={
            <StaffAvatar
              id={organization.id}
              image={organization.logo}
              name={organization.name}
              size={16}
            />
          }
          params={{ organizationId: organization.id }}
          to="/staff/organizations/$organizationId"
        >
          {organization.name}
        </NavLink>
      ))}
      <NavLink glyph={people.glyph} to={people.to}>
        {people.label}
      </NavLink>
    </SettingsFrame.NavGroup>
  );
}

export function StaffNav() {
  const user = useSessionUser();
  return user && isStaff(user) ? <StaffNavGroup /> : null;
}
