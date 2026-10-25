import type { Speaker } from "@/chat/chat-directory";
import { ChatAvatar } from "@/components/chat/chat-avatar";

export function PresenceAvatar({
  active,
  speaker,
}: {
  readonly active: boolean;
  readonly speaker: Speaker;
}) {
  return (
    <span className="relative size-4 shrink-0">
      <ChatAvatar size="xs" speaker={speaker} />
      {active ? (
        <span className="absolute -right-0.5 -bottom-0.5 size-1.75 rounded-tile bg-success ring-2 ring-panel" />
      ) : null}
    </span>
  );
}
