import type { ConversationId } from "@avazal/schema/chat-ids";
import { showChatFailure } from "@/chat/chat-toasts";
import { failureReason } from "@/chat/composer/send-failure";
import {
  fetchConversationLink,
  fetchWorkspaceLink,
} from "@/chat/provider-link-api";
import {
  useChatDirectory,
  useServiceName,
} from "@/components/chat/chat-context";

export type LinkTarget = ConversationId | "workspace";

export const openExternal = (
  resolve: () => Promise<string>,
  service: string
) => {
  const tab = window.open("", "_blank");
  resolve().then(
    (url) => {
      if (tab === null) {
        window.open(url, "_blank", "noopener");
        return;
      }
      tab.opener = null;
      tab.location.href = url;
    },
    (error: unknown) => {
      tab?.close();
      showChatFailure(
        "open-link",
        "Couldn't open the link",
        failureReason(error, service),
        () => openExternal(resolve, service)
      );
    }
  );
};

export function useOpenLink() {
  const { workspaceId } = useChatDirectory();
  const service = useServiceName();
  return (to: LinkTarget) => {
    if (to !== "workspace") {
      openExternal(() => fetchConversationLink(to), service);
      return;
    }
    if (workspaceId !== null) {
      openExternal(() => fetchWorkspaceLink(workspaceId), service);
    }
  };
}
