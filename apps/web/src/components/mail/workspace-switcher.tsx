import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@avazal/ui/components/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import { CheckIcon } from "@phosphor-icons/react";
import {
  MENU_ICON,
  MENU_ITEM,
  MENU_NOTE,
  MENU_SEPARATOR,
} from "@/components/mail/floating-menu";
import { WorkspaceLogo } from "@/components/mail/workspace-logo";
import { authClient } from "@/lib/auth-client";

const switchTo = async (organizationId: string) => {
  await authClient.organization.setActive({ organizationId });
  window.location.assign("/");
};

export function WorkspaceSwitcher() {
  const organizations = authClient.useListOrganizations().data ?? [];
  const activeId = authClient.useSession().data?.session.activeOrganizationId;
  if (organizations.length < 2) {
    return null;
  }
  return (
    <>
      <DropdownMenuSeparator className={MENU_SEPARATOR} />
      <DropdownMenuGroup>
        <p className={cn(MENU_NOTE, "h-6 font-medium")}>Workspaces</p>
        {organizations.map((organization) => (
          <DropdownMenuItem
            className={MENU_ITEM}
            key={organization.id}
            onClick={() => {
              if (organization.id !== activeId) {
                switchTo(organization.id);
              }
            }}
          >
            <WorkspaceLogo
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
