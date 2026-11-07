import type { ExternalId } from "@avazal/schema/chat/ids";
import type { Speaker } from "@/chat/directory/chat-directory";
import { useLivePresence } from "@/chat/realtime/use-realtime";
import { PresenceAvatar } from "@/components/chat/members/presence-avatar";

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
