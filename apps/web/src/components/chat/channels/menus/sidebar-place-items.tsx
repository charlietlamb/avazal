import type { Conversation } from "@avazal/schema/chat/chat";
import type { SidebarTarget } from "@avazal/schema/chat/sidebar/edits";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_ICON } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { openChannelDialog } from "@/chat/channels/channel-dialogs";
import { isDirect } from "@/chat/directory/chat-directory";
import { sectionLabel } from "@/chat/sidebar/sidebar-groups";
import {
  useSidebarEdit,
  useSidebarSections,
} from "@/chat/sidebar/use-sidebar-sections";
import { ChannelMenuItem } from "@/components/chat/channels/menus/channel-menu-item";
import { TargetItem } from "@/components/chat/channels/menus/place-target-item";
import { SectionIcon, StarIcon } from "@/components/chat/chat-icons";

export function SidebarPlaceItems({
  conversation,
}: {
  readonly conversation: Conversation;
}) {
  const { sections, sectionOf } = useSidebarSections();
  const edit = useSidebarEdit();
  const current = sectionOf(conversation.id);
  const starred = current?.type === "stars";
  const place = (target: SidebarTarget) =>
    edit.mutate({ _tag: "Place", conversationId: conversation.id, target });
  return (
    <>
      <ChannelMenuItem
        icon={<StarIcon />}
        label={starred ? "Unstar" : "Star"}
        onClick={() => place(starred ? "home" : "stars")}
      />
      <DropdownMenuSub>
        <DropdownMenuSubTrigger>
          <span className={cn(MENU_ICON, "flex items-center justify-center")}>
            <SectionIcon />
          </span>
          <span className="flex-1">Move to</span>
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent className="w-52">
          {sections
            .filter((section) => section.type === "standard")
            .map((section) => (
              <TargetItem
                current={current?.id === section.id}
                key={section.id}
                label={sectionLabel(section)}
                onClick={() => place(section.id)}
              />
            ))}
          <TargetItem
            current={current === null}
            label={sectionLabel({
              type: isDirect(conversation) ? "direct_messages" : "channels",
              name: null,
            })}
            onClick={() => place("home")}
          />
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() =>
              openChannelDialog({
                kind: "section-new",
                conversationId: conversation.id,
              })
            }
          >
            New section…
          </DropdownMenuItem>
        </DropdownMenuSubContent>
      </DropdownMenuSub>
    </>
  );
}
