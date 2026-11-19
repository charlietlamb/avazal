import type { SidebarRow } from "@avazal/schema/chat/api/read";
import { SidebarMenu } from "@avazal/ui/components/ui/sidebar/sidebar-menu";
import type { ReactNode } from "react";
import type { SidebarGroup } from "@/chat/sidebar/sidebar-groups";
import type { RowSync } from "@/chat/workspace/workspace-state";
import { ChatSidebarRow } from "@/components/chat/sidebar/chat-sidebar-row";
import { SidebarSectionMenu } from "@/components/chat/sidebar/sections/sidebar-section-menu";
import { SidebarSectionToggle } from "@/components/chat/sidebar/sections/sidebar-section-toggle";

export function SidebarSection({
  action,
  activeId,
  group,
  newestId,
  syncOf,
}: {
  readonly action?: ReactNode;
  readonly activeId: string | null;
  readonly group: SidebarGroup;
  readonly newestId: string | null;
  readonly syncOf: (row: SidebarRow) => RowSync;
}) {
  return (
    <div className="flex flex-col">
      <div className="group/section flex h-7 shrink-0 items-center justify-between pr-1 pl-2">
        <SidebarSectionMenu group={group}>
          <SidebarSectionToggle group={group} />
        </SidebarSectionMenu>
        {action}
      </div>
      <SidebarMenu className="gap-0">
        {group.rows.map((row) => (
          <ChatSidebarRow
            active={row.conversation.id === activeId}
            key={row.conversation.id}
            newest={row.conversation.id === newestId}
            row={row}
            sync={syncOf(row)}
          />
        ))}
      </SidebarMenu>
    </div>
  );
}
