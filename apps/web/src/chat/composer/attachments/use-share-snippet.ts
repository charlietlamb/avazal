import type { Conversation } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { plainRichText } from "@avazal/schema/chat/messages/rich-text";
import { useMutation } from "@tanstack/react-query";
import { useChatWrite } from "@/chat/composer/sending/chat-write";
import type { useChatSend } from "@/chat/composer/sending/use-chat-send";

export interface Snippet {
  readonly content: string;
  readonly language: string;
  readonly message: string;
  readonly title: string;
}

export const PLAIN_SNIPPET = "text";

const fileName = (snippet: Snippet) =>
  snippet.title.trim() === "" ? "Snippet" : snippet.title.trim();

export function useShareSnippet(
  conversation: Conversation,
  threadRootId: ExternalId | null,
  chat: ReturnType<typeof useChatSend>
) {
  const { backend } = useChatWrite();
  return useMutation({
    mutationFn: async (snippet: Snippet) => {
      const file = await backend.upload(
        conversation.workspaceId,
        new Blob([snippet.content], { type: "text/plain" }),
        fileName(snippet),
        {
          snippetType: snippet.language,
          ...(snippet.title.trim() === ""
            ? {}
            : { title: snippet.title.trim() }),
        }
      );
      chat.send({
        conversationId: conversation.id,
        threadRootId,
        broadcast: false,
        content: plainRichText(snippet.message.trim()),
        files: [file],
      });
    },
  });
}
