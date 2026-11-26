import { useQuery } from "@tanstack/react-query";
import { OrganizationLogo } from "@/components/shell/account/organization-logo";
import {
  fullOrganizationQuery,
  organizationSettingsQuery,
} from "@/settings/api/settings-queries";
import { brandDomain } from "@/settings/brand/brand-refresh";

const membersLabel = (count: number) =>
  count === 1 ? "1 member" : `${count} members`;

export function WorkspaceMenuHeader({
  organization,
}: {
  readonly organization: {
    readonly logo?: string | null;
    readonly metadata?: unknown;
    readonly name: string;
  };
}) {
  const settings = useQuery(organizationSettingsQuery).data;
  const members = useQuery(fullOrganizationQuery).data?.members.length;
  const detail = [
    settings ? brandDomain(settings) : null,
    members === undefined ? null : membersLabel(members),
  ]
    .filter((part) => part !== null)
    .join(" · ");
  return (
    <div className="flex items-center gap-2.5 px-2 pt-2 pb-2.5">
      <OrganizationLogo
        logo={organization.logo}
        metadata={organization.metadata}
        name={organization.name}
        size="header"
      />
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="truncate font-semibold text-ink text-sm">
          {organization.name}
        </span>
        <span className="h-4 truncate text-ink-muted text-xs">{detail}</span>
      </span>
    </div>
  );
}
