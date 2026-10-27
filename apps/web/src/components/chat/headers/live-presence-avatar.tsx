import type { ExternalId } from "@avazal/schema/chat-ids";
import type { Speaker } from "@/chat/chat-directory";
import { useLivePresence } from "@/chat/use-realtime";
import { PresenceAvatar } from "@/components/chat/presence-avatar";

export function LivePresenceAvatar({
  memberId,
  speaker,
}: {
  readonly memberId: ExternalId;
  readonly speaker: Speaker;
}) {
  return (
    <PresenceAvatar
      presence={useLivePresence(memberId)}
      size="sm"
      speaker={speaker}
    />
  );
}
