import type { Presence } from "@avazal/schema/chat";
import type { Speaker } from "@/chat/chat-directory";
import { presenceLook } from "@/chat/realtime-model";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { PresenceDot } from "@/components/chat/presence-dot";

export function PresenceAvatar({
  presence,
  speaker,
}: {
  readonly presence: Presence | null;
  readonly speaker: Speaker;
}) {
  const { now } = useChatDirectory();
  const look = presenceLook(presence, now);
  return (
    <span className="relative size-4 shrink-0" title={look?.label}>
      <ChatAvatar size="xs" speaker={speaker} />
      {look === null ? null : (
        <PresenceDot
          className="absolute -right-0.5 -bottom-0.5 size-1.75 outline-2 outline-panel"
          dot={look.dot}
        />
      )}
    </span>
  );
}
