import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { PlugsConnectedIcon, PlusIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";

export function AgentsNav({
  canStart,
  onNewRun,
  toFix,
}: {
  readonly canStart: boolean;
  readonly onNewRun: () => void;
  readonly toFix: number;
}) {
  return (
    <ul aria-label="Agents" className="flex flex-col">
      <SidebarItem>
        <SidebarItem.Button
          className="h-6.5"
          disabled={!canStart}
          onClick={onNewRun}
        >
          <SidebarItem.Icon>
            <PlusIcon />
          </SidebarItem.Icon>
          <SidebarItem.Label>New run</SidebarItem.Label>
          <SidebarItem.Slot variant="count">N</SidebarItem.Slot>
        </SidebarItem.Button>
      </SidebarItem>
      <SidebarItem>
        <SidebarItem.Button
          className="h-6.5"
          render={<Link to="/settings/coding-agents" />}
        >
          <SidebarItem.Icon>
            <PlugsConnectedIcon />
          </SidebarItem.Icon>
          <SidebarItem.Label>Agents</SidebarItem.Label>
          {toFix > 0 ? (
            <SidebarItem.Slot
              className="w-auto pr-1 text-warning"
              variant="count"
            >
              {toFix} to fix
            </SidebarItem.Slot>
          ) : null}
        </SidebarItem.Button>
      </SidebarItem>
    </ul>
  );
}
