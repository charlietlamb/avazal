import { OAuthDetail } from "@/components/oauth/oauth-detail";
import type { OAuthUser, Organization } from "@/components/oauth/oauth-types";
import { OrganizationLogo } from "@/components/shell/account/organization-logo";
import { ContactAvatar } from "@/contacts/contact-avatar";

export function OAuthDetails({
  redirectHost,
  user,
  workspace,
}: {
  readonly redirectHost: string | null;
  readonly user: OAuthUser;
  readonly workspace: Organization | undefined;
}) {
  return (
    <dl className="flex flex-col border-border-subtle border-t">
      <OAuthDetail label="Acts as">
        <ContactAvatar
          email={user.email}
          image={user.image}
          name={user.name}
          owner
        />
        <span className="truncate">{user.email}</span>
      </OAuthDetail>
      {workspace === undefined ? null : (
        <OAuthDetail label="Workspace">
          <OrganizationLogo
            logo={workspace.logo}
            metadata={workspace.metadata}
            name={workspace.name}
          />
          <span className="truncate">{workspace.name}</span>
        </OAuthDetail>
      )}
      {redirectHost === null ? null : (
        <OAuthDetail label="Returns to">
          <span className="truncate font-mono text-xs">{redirectHost}</span>
        </OAuthDetail>
      )}
    </dl>
  );
}
