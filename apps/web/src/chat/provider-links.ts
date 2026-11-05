import type { ConversationId } from "@avazal/schema/chat-ids";
import {
  fetchConversationLink,
  fetchWorkspaceLink,
} from "@/chat/provider-link-api";
import { useChatDirectory } from "@/components/chat/chat-context";

export type LinkTarget = ConversationId | "workspace";

export const openExternal = (resolve: () => Promise<string>) => {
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
      console.error("Open link failed", error);
    }
  );
};

export function useOpenLink() {
  const { workspaceId } = useChatDirectory();
  return (to: LinkTarget) => {
    if (to !== "workspace") {
      openExternal(() => fetchConversationLink(to));
      return;
    }
    if (workspaceId !== null) {
      openExternal(() => fetchWorkspaceLink(workspaceId));
    }
  };
}
