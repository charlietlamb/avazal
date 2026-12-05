import {
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { useSidebar } from "@avazal/ui/components/ui/sidebar/sidebar-provider";
import { ArrowsLeftRightIcon, CheckIcon } from "@phosphor-icons/react";
import type { Workspace } from "@/ledger/api/contract/workspace";
import { Menu } from "@/ledger/components/menu/menu";
import { MENU_ROW } from "@/ledger/components/menu/menu-row";
import { WorkspaceIcon } from "@/ledger/components/workspace-icon/workspace-icon";

export function ChangeWorkspaceMenu({
  activeId,
  onSwitch,
  workspaces,
}: {
  readonly activeId: string;
  readonly onSwitch: (id: string) => void;
  readonly workspaces: readonly Pick<Workspace, "id" | "logo" | "name">[];
}) {
  const { isMobile } = useSidebar();

  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger className={MENU_ROW}>
        <ArrowsLeftRightIcon
          aria-hidden="true"
          className="size-3.5 text-icon"
        />
        <span className="grow">Change workspace</span>
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent
        aria-label="Change workspace"
        className="w-60 min-w-0 rounded-[10px] p-1 font-display"
        side={isMobile ? "bottom" : "right"}
      >
        {workspaces.map(({ id, logo, name }) => (
          <Menu.Item
            aria-current={id === activeId ? true : undefined}
            disabled={id === activeId}
            key={id}
            onClick={() => onSwitch(id)}
          >
            <WorkspaceIcon logo={logo} size={20} />
            <span className="min-w-0 grow truncate">{name}</span>
            {id === activeId ? (
              <CheckIcon aria-hidden="true" className="size-3.5 text-icon" />
            ) : null}
          </Menu.Item>
        ))}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}
