import { Logo } from "@avazal/ui/components/brand/logo";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { RailFrame } from "@avazal/ui/components/rail-frame/rail-frame";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import {
  AccountPersonIcon,
  AccountSlidersIcon,
} from "@/components/shell/account/account-menu-icons";
import { OrganizationLogo } from "@/components/shell/account/organization-logo";
import { useWorkspaces } from "@/components/shell/account/use-workspaces";
import { WorkspaceSwitcher } from "@/components/shell/account/workspace-switcher";
import { WorkspaceMenuHeader } from "@/components/shell/rail/workspace-menu-header";
import { useOpenTab } from "@/tabs/navigation/use-open-tab";
import { settingsTab } from "@/tabs/store/tab-schema";

export function RailWorkspaceMenu({
  children,
}: {
  readonly children?: ReactNode;
}) {
  const { active, pending } = useWorkspaces();
  const openTab = useOpenTab();
  if (pending) {
    return <span className="size-7 rounded-md bg-avatar-gray" />;
  }
  if (active === null) {
    return <Logo className="size-4.5 text-ink" />;
  }
  return (
    <DropdownMenu>
      <RailFrame.Tooltip
        content={active.name}
        trigger={
          <DropdownMenuTrigger
            aria-label={`${active.name} workspace`}
            className={cn(
              "rounded-md outline-none transition-opacity hover:opacity-90 data-popup-open:ring-1 data-popup-open:ring-edge data-popup-open:ring-offset-2 data-popup-open:ring-offset-background",
              FOCUS_RING
            )}
          >
            <OrganizationLogo
              logo={active.logo}
              metadata={active.metadata}
              name={active.name}
              size="rail"
            />
          </DropdownMenuTrigger>
        }
      />
      <DropdownMenuContent
        align="start"
        className="w-70"
        side="right"
        sideOffset={8}
      >
        <WorkspaceMenuHeader organization={active} />
        <WorkspaceSwitcher />
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => openTab(settingsTab("members"))}>
          <AccountPersonIcon />
          Invite people
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => openTab(settingsTab("organization"))}>
          <AccountSlidersIcon />
          Workspace settings
        </DropdownMenuItem>
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
