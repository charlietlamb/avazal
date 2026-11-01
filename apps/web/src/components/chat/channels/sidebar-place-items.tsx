import type { Conversation } from "@avazal/schema/chat";
import type { SidebarTarget } from "@avazal/schema/chat-sidebar-edits";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { MENU_HINT, MENU_ICON } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { openChannelDialog } from "@/chat/channel-dialogs";
import { isDirect } from "@/chat/chat-directory";
import { sectionLabel } from "@/chat/sidebar-groups";
import {
  useSidebarEdit,
  useSidebarSections,
} from "@/chat/use-sidebar-sections";
import { ChannelMenuItem } from "@/components/chat/channels/channel-menu-item";
import {
  SectionIcon,
  SmallCheckIcon,
  StarIcon,
} from "@/components/chat/chat-icons";

function TargetItem({
  current,
  label,
  onClick,
}: {
  readonly current: boolean;
  readonly label: string;
  readonly onClick: () => void;
}) {
  return (
    <DropdownMenuItem onClick={onClick}>
      <span className="flex-1 truncate">{label}</span>
      {current ? <SmallCheckIcon className={MENU_HINT} /> : null}
    </DropdownMenuItem>
  );
}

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
