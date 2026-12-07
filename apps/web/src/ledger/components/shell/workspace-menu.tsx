import { DropdownMenuSeparator } from "@avazal/ui/components/overlays/dropdown-menu";
import { CheckIcon } from "@phosphor-icons/react";
import { useNavigate } from "@tanstack/react-router";
import type { Workspace } from "@/ledger/api/contract/workspace";
import { plusGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import {
  peopleGlyph,
  settingsGlyph,
} from "@/ledger/components/icon/glyphs/nav-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { Menu } from "@/ledger/components/menu/menu";
import { useWorkspaceActions } from "@/ledger/components/shell/use-workspace-actions";
import { WorkspaceIcon } from "@/ledger/components/workspace-icon/workspace-icon";

export function WorkspaceMenu({
  activeId,
  onCreate,
  workspaces,
}: {
  readonly activeId: string;
  readonly onCreate: () => void;
  readonly workspaces: readonly Pick<Workspace, "id" | "logo" | "name">[];
}) {
  const navigate = useNavigate();
  const { switchTo } = useWorkspaceActions();
  return (
    <Menu.Popup align="start" className="w-60 p-1">
      {workspaces.map(({ id, logo, name }) => (
        <Menu.Item
          aria-current={id === activeId ? true : undefined}
          key={id}
          onClick={id === activeId ? undefined : () => switchTo.mutate(id)}
        >
          <WorkspaceIcon logo={logo} size={20} />
          <span className="min-w-0 grow truncate">{name}</span>
          {id === activeId ? (
            <CheckIcon aria-hidden="true" className="size-3.5 text-icon" />
          ) : null}
        </Menu.Item>
      ))}
      <Menu.Item onClick={onCreate}>
        <Icon className="text-icon" glyph={plusGlyph} size={14} />
        Create workspace
      </Menu.Item>
      <DropdownMenuSeparator />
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
