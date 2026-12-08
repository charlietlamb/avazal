import type { Conversation } from "@avazal/schema/chat/chat";
import { ConvertToPrivate } from "@avazal/schema/desktop/slack/slack-channel-requests";
import { useQueryClient } from "@tanstack/react-query";
import { useSlackSession } from "@/chat/channels/use-slack-actions";
import { askSlack } from "@/lib/desktop/ask-slack";
import { DesktopRequired } from "@/lib/desktop/desktop-required";

const NO_SESSION = "Open the desktop app to make this channel private";

export function useMakePrivate() {
  const session = useSlackSession();
  const queryClient = useQueryClient();
  return async (conversation: Conversation) => {
    if (session === null) {
      throw new DesktopRequired({ message: NO_SESSION });
    }
    await askSlack(
      session.call,
      new ConvertToPrivate({
        workspaceId: session.workspaceId,
        conversationId: conversation.externalId,
      })
    );
    await queryClient.invalidateQueries({
      queryKey: ["chat", session.workspaceId],
    });
  };
}
