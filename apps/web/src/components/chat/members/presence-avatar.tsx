import type { Presence } from "@avazal/schema/chat/chat";
import { Avatar } from "@avazal/ui/components/avatar/avatar";
import { cn } from "@avazal/ui/lib/utils";
import type { Speaker } from "@/chat/directory/chat-directory";
import { presenceLook } from "@/chat/realtime/realtime-model";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

const LOOK = {
  xs: { slot: "size-4", dot: "-right-0.5 -bottom-0.5 size-1.75" },
  sm: { slot: "size-5", dot: "-right-0.75 -bottom-0.75 size-2.25" },
} as const;

export function PresenceAvatar({
  presence,
  size = "xs",
  speaker,
}: {
  readonly presence: Presence | null;
  readonly size?: keyof typeof LOOK;
  readonly speaker: Speaker;
}) {
  const { now } = useChatDirectory();
  const look = presenceLook(presence, now);
  return (
    <span
      className={cn("relative shrink-0", LOOK[size].slot)}
      title={look?.label}
    >
      <ChatAvatar size={size} speaker={speaker} />
      {look === null ? null : (
        <Avatar.Presence
          className={cn("absolute outline-2 outline-panel", LOOK[size].dot)}
          status={look.dot}
        />
      )}
    </span>
  );
}
