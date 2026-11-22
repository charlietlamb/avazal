import type { MessagePage } from "@avazal/schema/chat/api/read";
import type { Conversation, ConversationTab } from "@avazal/schema/chat/chat";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import type {
  CreatedSurface,
  SurfaceCreate,
} from "@avazal/schema/chat/surfaces";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useChatSend } from "@/chat/composer/sending/use-chat-send";
import { chatKeys } from "@/chat/data/chat-keys";
import { panelSearch } from "@/chat/search/chat-search-patches";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { useChatNavigate } from "@/chat/view/use-chat-navigate";
import type { ErrorMeta } from "@/errors/error-policy";

const linkPost = (url: string): RichText => ({
  blocks: [{ _tag: "Section", inlines: [{ _tag: "Link", url }] }],
});

const tabOf = (created: CreatedSurface): ConversationTab => ({
  kind: created.kind,
  label: created.title ?? "",
  fileId: created.fileId,
});

export function useCreateSurface(conversation: Conversation, meta?: ErrorMeta) {
  const backend = useSurfacesBackend();
  const queryClient = useQueryClient();
  const navigate = useChatNavigate();
  const chat = useChatSend(conversation);
  const { id, workspaceId } = conversation;
  return useMutation({
    meta,
    mutationFn: (request: SurfaceCreate) => backend.createSurface(id, request),
    onSuccess: (created) => {
      queryClient.setQueriesData<MessagePage>(
        { queryKey: chatKeys.messages(workspaceId, id) },
        (page) =>
          page && {
            ...page,
            conversation: {
              ...page.conversation,
              tabs: [...page.conversation.tabs, tabOf(created)],
            },
          }
      );
      navigate(panelSearch({ kind: created.kind, fileId: created.fileId }));
      if (created.link !== null) {
        chat.send({
          conversationId: id,
          threadRootId: null,
          broadcast: false,
          content: linkPost(created.link.webUrl),
          files: [],
        });
      }
      return Promise.all([
        queryClient.invalidateQueries({
          queryKey: chatKeys.conversation(workspaceId, id),
        }),
        queryClient.invalidateQueries({
          queryKey: chatKeys.canvases(workspaceId),
        }),
      ]);
    },
  });
}
