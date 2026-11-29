import type { SidebarRow } from "@avazal/schema/chat/api/read";
import type { RefObject } from "react";
import type { SidebarGroup } from "@/chat/sidebar/sidebar-groups";
import type { RowSync } from "@/chat/workspace/workspace-state";
import { CreateChannelButton } from "@/components/chat/channels/create/create-channel-button";
import { SidebarSection } from "@/components/chat/sidebar/sections/sidebar-section";
import { useSidebarWindow } from "@/components/chat/sidebar/sections/use-sidebar-window";

export function SidebarSections({
  activeId,
  groups,
  newestId,
  scroller,
  syncOf,
}: {
  readonly activeId: string | null;
  readonly groups: readonly SidebarGroup[];
  readonly newestId: string | null;
  readonly scroller: RefObject<HTMLDivElement | null>;
  readonly syncOf: (row: SidebarRow) => RowSync;
}) {
  const { after, before, list, sections } = useSidebarWindow(groups, scroller);
  return (
    <div className="px-2 pt-3 pb-4">
      <div className="flex flex-col" ref={list}>
        <div aria-hidden="true" style={{ height: before }} />
        {sections.map((section) => (
          <SidebarSection
            action={
              section.group.section.type === "channels" ? (
                <CreateChannelButton />
              ) : null
            }
            activeId={activeId}
            key={section.group.section.id}
            newestId={newestId}
            section={section}
            syncOf={syncOf}
          />
        ))}
        <div aria-hidden="true" style={{ height: after }} />
      </div>
    </div>
  );
}
