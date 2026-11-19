import type { SidebarRow } from "@avazal/schema/chat/api/read";
import type { SidebarGroup } from "@/chat/sidebar/sidebar-groups";
import type { RowSync } from "@/chat/workspace/workspace-state";
import { CreateChannelButton } from "@/components/chat/channels/create/create-channel-button";
import { SidebarSection } from "@/components/chat/sidebar/sections/sidebar-section";

export function SidebarSections({
  activeId,
  groups,
  newestId,
  syncOf,
}: {
  readonly activeId: string | null;
  readonly groups: readonly SidebarGroup[];
  readonly newestId: string | null;
  readonly syncOf: (row: SidebarRow) => RowSync;
}) {
  return (
    <div className="flex flex-col gap-3 px-2 pt-2.5 pb-4">
      {groups.map((group) => (
        <SidebarSection
          action={
            group.section.type === "channels" ? <CreateChannelButton /> : null
          }
          activeId={activeId}
          group={group}
          key={group.section.id}
          newestId={newestId}
          syncOf={syncOf}
        />
      ))}
    </div>
  );
}
