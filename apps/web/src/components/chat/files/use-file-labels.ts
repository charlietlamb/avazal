import type { Conversation } from "@avazal/schema/chat/chat";
import type { FileEntry } from "@avazal/schema/chat/surfaces";
import { memberName } from "@/chat/directory/chat-directory";
import { sharedInLabel } from "@/chat/media/file-kinds";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { useConversationById } from "@/components/chat/surfaces/use-conversation-by-id";

export interface FileLabels {
  readonly conversation: Conversation | undefined;
  readonly place: string | null;
  readonly sharer: string | null;
}

export function useFileLabels() {
  const { members } = useChatDirectory();
  const conversationById = useConversationById();
  return (entry: FileEntry): FileLabels => {
    const conversation =
      entry.conversationId === null
        ? undefined
        : conversationById(entry.conversationId);
    return {
      conversation,
      place: sharedInLabel(conversation),
      sharer:
        entry.sharedBy === null ? null : memberName(members, entry.sharedBy),
    };
  };
}
