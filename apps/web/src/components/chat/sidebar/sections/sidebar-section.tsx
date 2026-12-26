import type { SidebarRow } from "@avazal/schema/chat/api/read";
import { SidebarMenu } from "@avazal/ui/components/ui/sidebar/sidebar-menu";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import type { WindowedSection } from "@/chat/sidebar/sidebar-window";
import type { RowSync } from "@/chat/workspace/workspace-state";
import { ChatSidebarRow } from "@/components/chat/sidebar/chat-sidebar-row";
import { SidebarSectionMenu } from "@/components/chat/sidebar/sections/sidebar-section-menu";
import { SidebarSectionToggle } from "@/components/chat/sidebar/sections/sidebar-section-toggle";

export function SidebarSection({
  action,
  activeId,
  jumpId,
  section: { first, group, header, rows },
  syncOf,
}: {
  readonly action?: ReactNode;
  readonly activeId: string | null;
  readonly jumpId: string | null;
  readonly section: WindowedSection;
  readonly syncOf: (row: SidebarRow) => RowSync;
}) {
  return (
    <div className="flex flex-col">
      {header ? (
        <div
          className={cn(
            "group/section flex h-7 shrink-0 items-center justify-between pr-1 pl-2",
            !first && "mt-3"
          )}
        >
          <SidebarSectionMenu group={group}>
            <SidebarSectionToggle group={group} />
          </SidebarSectionMenu>
          {action}
        </div>
      ) : null}
      <SidebarMenu className="gap-0">
        {rows.map((row) => (
          <ChatSidebarRow
            active={row.conversation.id === activeId}
            jumpTarget={row.conversation.id === jumpId}
            key={row.conversation.id}
            row={row}
            sync={syncOf(row)}
          />
        ))}
      </SidebarMenu>
    </div>
  );
}
