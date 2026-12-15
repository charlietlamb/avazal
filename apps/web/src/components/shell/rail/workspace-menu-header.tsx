import { plural } from "@avazal/ui/lib/text/plural";
import { useQuery } from "@tanstack/react-query";
import { MenuIdentityHeader } from "@/components/shell/account/menu-identity-header";
import { OrganizationLogo } from "@/components/shell/account/organization-logo";
import {
  fullOrganizationQuery,
  organizationSettingsQuery,
} from "@/settings/api/settings-queries";
import { brandDomain } from "@/settings/brand/brand-refresh";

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
    members === undefined ? null : plural(members, "member"),
  ]
    .filter((part) => part !== null)
    .join(" · ");
  return (
    <MenuIdentityHeader
      detail={detail}
      detailClassName="h-4"
      name={organization.name}
    >
      <OrganizationLogo
        logo={organization.logo}
        metadata={organization.metadata}
        name={organization.name}
        size="header"
      />
    </MenuIdentityHeader>
  );
}
