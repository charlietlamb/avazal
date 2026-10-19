import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@avazal/ui/components/dropdown-menu";
import { CheckIcon } from "@phosphor-icons/react";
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
        <p className="px-2 pt-1 pb-1.5 text-ink-faint text-xs leading-4">
          Workspaces
        </p>
        {organizations.map((organization) => (
          <DropdownMenuItem
            key={organization.id}
            onClick={() => {
              if (organization.id !== activeId) {
                switchTo(organization.id);
              }
            }}
          >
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
