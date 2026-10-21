import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@avazal/ui/components/dropdown-menu";
import { MENU_NOTE } from "@avazal/ui/lib/popup";
import { CheckIcon } from "@phosphor-icons/react";
import { darkLogoOf, WorkspaceLogo } from "@/components/mail/workspace-logo";
import { authClient } from "@/lib/auth-client";

const switchTo = async (organizationId: string) => {
  await authClient.organization.setActive({ organizationId });
  window.location.assign("/inbox");
};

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
        <p className={MENU_NOTE}>Workspaces</p>
        {organizations.map((organization) => (
          <DropdownMenuItem
            key={organization.id}
            onClick={() => {
              if (organization.id !== activeId) {
                switchTo(organization.id);
              }
            }}
          >
            <WorkspaceLogo
              darkLogo={darkLogoOf(organization.metadata)}
              logo={organization.logo}
              name={organization.name}
            />
            <span className="flex-1 truncate">{organization.name}</span>
            {organization.id === activeId ? (
              <CheckIcon className="size-3.5" />
            ) : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuGroup>
    </>
  );
}
