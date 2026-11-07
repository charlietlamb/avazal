import {
  ContextMenu,
  ContextMenuTrigger,
} from "@avazal/ui/components/overlays/context-menu";
import {
  DropdownMenuContent,
  DropdownMenuSeparator,
} from "@avazal/ui/components/overlays/dropdown-menu";
import type { ReactNode } from "react";
import { openChannelDialog } from "@/chat/channels/channel-dialogs";
import type { SidebarGroup } from "@/chat/sidebar/sidebar-groups";
import { useSidebarEdit } from "@/chat/sidebar/use-sidebar-sections";
import { ChannelMenuItem } from "@/components/chat/channels/menus/channel-menu-item";
import {
  ChevronRightIcon,
  PencilIcon,
  SectionIcon,
  TrashIcon,
} from "@/components/chat/chat-icons";

export function SidebarSectionMenu({
  children,
  group,
}: {
  readonly children: ReactNode;
  readonly group: SidebarGroup;
}) {
  const edit = useSidebarEdit();
  const { section } = group;
  const custom = section.type === "standard";
  return (
    <ContextMenu>
      <ContextMenuTrigger className="contents">{children}</ContextMenuTrigger>
      <DropdownMenuContent className="w-56" data-design="sidebar-section-menu">
        <ChannelMenuItem
          icon={<ChevronRightIcon />}
          label={group.collapsed ? "Expand" : "Collapse"}
          onClick={() =>
            edit.mutate({
              _tag: "Collapse",
              sectionId: section.id,
              collapsed: !group.collapsed,
            })
          }
        />
        {custom ? (
          <ChannelMenuItem
            icon={<PencilIcon />}
            label="Rename section"
            onClick={() =>
              openChannelDialog({ kind: "section-rename", section })
            }
          />
        ) : null}
        <ChannelMenuItem
          icon={<SectionIcon />}
          label="New section…"
          onClick={() =>
            openChannelDialog({ kind: "section-new", conversationId: null })
          }
        />
        {custom ? (
          <>
            <DropdownMenuSeparator />
            <ChannelMenuItem
              danger
              icon={<TrashIcon />}
              label="Delete section"
              onClick={() =>
                openChannelDialog({ kind: "section-delete", section })
              }
            />
          </>
        ) : null}
      </DropdownMenuContent>
    </ContextMenu>
  );
}
