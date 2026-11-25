import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { PlugsConnectedIcon, PlusIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";

export function AgentsNav({
  agents,
  canStart,
  onNewRun,
  toFix,
}: {
  readonly agents: number;
  readonly canStart: boolean;
  readonly onNewRun: () => void;
  readonly toFix: number;
}) {
  return (
    <ul aria-label="Agents" className="flex flex-col">
      <SidebarItem>
        <SidebarItem.Button
          className="h-7"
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
          className="h-7"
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
          ) : (
            <SidebarItem.Slot variant="count">
              {agents > 0 ? agents : null}
            </SidebarItem.Slot>
          )}
        </SidebarItem.Button>
      </SidebarItem>
    </ul>
  );
}
