import { permits } from "@avazal/schema/access/org-permissions";
import {
  hasMessageEmoji,
  isExternalSlackEmoji,
} from "@avazal/schema/chat/messages/external-emoji";
import { toast } from "@avazal/ui/components/toast/show-toast";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { use } from "react";
import { importChatEmoji } from "@/chat/api/workspace-api";
import { emojiQuery, workspacesQuery } from "@/chat/data/chat-queries";
import { standardGlyph } from "@/chat/emoji/emoji";
import { MessageContext } from "@/components/chat/message/message-context";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { organizationSettingsQuery } from "@/settings/api/settings-queries";

export function useChatEmojiImport(name: string, url?: string) {
  const { workspaceId, provider, emoji } = useChatDirectory();
  const context = use(MessageContext);
  const message = context?.state.message;
  const candidate =
    url !== undefined &&
    provider === "slack" &&
    workspaceId !== null &&
    context?.actions != null &&
    !context.state.editing &&
    message !== undefined &&
    standardGlyph(name) === undefined &&
    !emoji.has(name) &&
    hasMessageEmoji(message, name, url);
  const { data: connections } = useQuery({
    ...workspacesQuery,
    enabled: candidate,
    subscribed: candidate,
  });
  const workspace = connections?.find(
    (entry) => entry.workspace.id === workspaceId
  )?.workspace;
  const external =
    candidate &&
    workspace !== undefined &&
    isExternalSlackEmoji(workspace.externalId, name, url);
  const { data: organization } = useQuery({
    ...organizationSettingsQuery,
    enabled: external,
    subscribed: external,
  });
  const { data: catalog } = useQuery({
    ...emojiQuery(external ? workspaceId : null),
    subscribed: external,
  });
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: importChatEmoji,
    onSuccess: (_, input) => {
      toast.success({
        id: "chat-emoji-import",
        title: "Emoji available in your picker",
      });
      return client.invalidateQueries(emojiQuery(input.workspaceId));
    },
    onError: () => {
      toast.error({ id: "chat-emoji-import", title: "Couldn’t add emoji" });
    },
  });
  if (
    !external ||
    organization === undefined ||
    !permits(organization.role, { chatImport: ["manage"] }) ||
    catalog === undefined ||
    catalog.some((entry) => entry.name === name)
  ) {
    return null;
  }
  return {
    pending: mutation.isPending,
    add: () =>
      mutation.mutate({
        workspaceId,
        emoji: {
          conversationId: message.conversationId,
          messageId: message.id,
          name,
          url,
        },
      }),
  };
}
