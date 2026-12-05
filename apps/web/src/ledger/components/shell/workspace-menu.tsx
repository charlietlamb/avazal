import { DropdownMenuSeparator } from "@avazal/ui/components/overlays/dropdown-menu";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useAccount } from "@/ledger/api/account-context";
import { showsSampleData } from "@/ledger/api/ledger";
import {
  peopleGlyph,
  settingsGlyph,
} from "@/ledger/components/icon/glyphs/nav-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { Menu } from "@/ledger/components/menu/menu";
import { ChangeWorkspaceMenu } from "@/ledger/components/shell/change-workspace-menu";
import { WorkspaceIcon } from "@/ledger/components/workspace-icon/workspace-icon";
import { capitalize } from "@/ledger/lib/capitalize";
import { sessionOptions } from "@/ledger/queries/settings-queries";

export function WorkspaceMenu() {
  const navigate = useNavigate();
  const { data: session } = useSuspenseQuery(sessionOptions());
  const account = useAccount();
  const { data: workspaces } = useQuery({
    enabled: !showsSampleData,
    queryKey: ["ledger", "workspace-memberships"],
    queryFn: account.listWorkspaces,
  });
  return (
    <Menu.Popup align="start" className="w-60 p-1">
      <div className="flex items-center gap-2.5 px-2 py-2">
        <WorkspaceIcon logo={session.workspace.logo} />
        <div className="flex min-w-0 flex-col">
          <span className="truncate font-semibold text-ink text-label/4.5">
            {session.workspace.name}
          </span>
          <span className="text-2xs/3.5 text-ink-faint">
            {capitalize(session.role)}
          </span>
        </div>
      </div>
      <DropdownMenuSeparator />
      {workspaces && workspaces.length > 1 ? (
        <>
          <ChangeWorkspaceMenu
            activeId={session.workspace.id}
            onSwitch={account.switchWorkspace}
            workspaces={workspaces}
          />
          <DropdownMenuSeparator />
        </>
      ) : null}
      <Menu.Item onClick={() => navigate({ to: "/settings/general" })}>
        <Icon className="text-icon" glyph={settingsGlyph} size={14} />
        Workspace settings
      </Menu.Item>
      <Menu.Item onClick={() => navigate({ to: "/settings/members" })}>
        <Icon className="text-icon" glyph={peopleGlyph} size={14} />
        Invite people
      </Menu.Item>
    </Menu.Popup>
  );
}
