import type { ExternalId } from "@avazal/schema/chat/ids";
import { memberSpeaker } from "@/chat/directory/chat-directory";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

const MAX_FACES = 3;

export function HuddleFaces({
  memberIds,
}: {
  readonly memberIds: readonly ExternalId[];
}) {
  const { me, members } = useChatDirectory();
  return (
    <span className="flex shrink-0 gap-0.5">
      {memberIds
        .filter((memberId) => memberId !== me)
        .slice(0, MAX_FACES)
        .map((memberId) => (
          <ChatAvatar
            key={memberId}
            size="xs"
            speaker={memberSpeaker(members, memberId)}
          />
        ))}
    </span>
  );
}
