import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_ICON } from "@avazal/ui/lib/popup";
import { CheckIcon } from "@phosphor-icons/react";
import { OrganizationLogo } from "@/components/shell/account/organization-logo";
import { startSwitchWorkspace } from "@/errors/show-error-toast";
import { authClient } from "@/lib/auth/auth-client";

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
                startSwitchWorkspace(organization.id);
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
