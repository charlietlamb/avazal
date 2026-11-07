import type { ExternalId } from "@avazal/schema/chat/ids";
import { memberSpeaker } from "@/chat/directory/chat-directory";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function MemberAvatar({ memberId }: { readonly memberId: ExternalId }) {
  const { members } = useChatDirectory();
  return <ChatAvatar size="xs" speaker={memberSpeaker(members, memberId)} />;
}
