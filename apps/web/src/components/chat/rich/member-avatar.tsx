import type { ExternalId } from "@avazal/schema/chat/ids";
import { memberSpeaker } from "@/chat/chat-directory";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";

export function MemberAvatar({ memberId }: { readonly memberId: ExternalId }) {
  const { members } = useChatDirectory();
  return <ChatAvatar size="xs" speaker={memberSpeaker(members, memberId)} />;
}
