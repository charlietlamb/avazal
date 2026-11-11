import type { ChatOrg, Conversation } from "@avazal/schema/chat/chat";
import { cn } from "@avazal/ui/lib/utils";
import type { Speaker } from "@/chat/directory/chat-directory";
import { ChannelRowIcon } from "@/components/chat/channels/channel-row-icon";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { OrgIcon } from "@/components/chat/workspace/org-badge";
import { OrgCorner } from "@/components/chat/workspace/org-corner";

const AVATAR = "rounded-xs text-2xs";

export function SidebarRowLeading({
  avatars,
  conversation,
  org,
  speaker,
}: {
  readonly avatars: boolean;
  readonly conversation: Conversation;
  readonly org: ChatOrg | null;
  readonly speaker: Speaker | null;
}) {
  if (speaker === null) {
    return org === null ? (
      <ChannelRowIcon conversation={conversation} />
    ) : (
      <OrgIcon
        className="size-3.5 shrink-0 rounded-xs text-4xs leading-2.5"
        org={org}
      />
    );
  }
  if (!avatars) {
    return (
      <span className="flex w-4.5 shrink-0 justify-center">
        {org === null ? (
          <span className="size-2 rounded-full ring-1 ring-ink-faint ring-inset" />
        ) : (
          <OrgIcon
            className="size-3 rounded-xs text-badge leading-2"
            org={org}
          />
        )}
      </span>
    );
  }
  if (org === null) {
    return <ChatAvatar className={AVATAR} size="row" speaker={speaker} />;
  }
  return (
    <span className="relative size-4.5 shrink-0">
      <ChatAvatar
        className={cn(AVATAR, "avatar-corner-cut")}
        size="row"
        speaker={speaker}
      />
      <OrgCorner org={org} size="row" />
    </span>
  );
}
