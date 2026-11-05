import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@avazal/ui/components/dropdown-menu";
import { MENU_ICON } from "@avazal/ui/lib/popup";
import { CheckIcon } from "@phosphor-icons/react";
import { OrganizationLogo } from "@/components/shell/organization-logo";
import { authClient } from "@/lib/auth-client";
import { switchWorkspace } from "@/lib/auth-session-actions";

const switchTo = (organizationId: string) =>
  switchWorkspace(organizationId).catch((error: unknown) =>
    console.error("Workspace switch failed", error)
  );

export function WorkspaceSwitcher() {
  const organizations = authClient.useListOrganizations().data ?? [];
  const activeId = authClient.useSession().data?.session.activeOrganizationId;
  if (organizations.length < 2) {
    return null;
  }
  return (
    <>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
        {organizations.map((organization) => (
          <DropdownMenuItem
            key={organization.id}
            onClick={() => {
              if (organization.id !== activeId) {
                switchTo(organization.id);
              }
            }}
          >
            <OrganizationLogo
              logo={organization.logo}
              metadata={organization.metadata}
              name={organization.name}
            />
            <span className="flex-1 truncate">{organization.name}</span>
            {organization.id === activeId ? (
              <CheckIcon className={MENU_ICON} />
            ) : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuGroup>
    </>
  );
}
