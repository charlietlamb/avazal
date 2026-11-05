import type { ConversationId } from "@avazal/schema/chat-ids";
import type { ProviderLink } from "@avazal/schema/provider-link";
import {
  fetchConversationLink,
  fetchWorkspaceLink,
} from "@/chat/provider-link-api";
import { useChatDirectory } from "@/components/chat/chat-context";
import { desktop } from "@/lib/desktop";
import { openOutside } from "@/lib/open-outside";

export type LinkTarget = ConversationId | "workspace";

const failed = (error: unknown) => console.error("Open link failed", error);

export const urlLink = (url: string): ProviderLink => ({
  appUrl: url,
  webUrl: url,
});

export const openProviderLink = (link: ProviderLink) => {
  if (desktop === null) {
    openOutside(link.webUrl);
  } else {
    desktop.invoke("openSlack", link.appUrl).catch(failed);
  }
};

export const openExternal = (resolve: () => Promise<ProviderLink>) => {
  if (desktop !== null) {
    resolve().then(openProviderLink, failed);
    return;
  }
  const tab = window.open("", "_blank");
  resolve().then(
    ({ webUrl }) => {
      if (tab === null) {
        window.open(webUrl, "_blank", "noopener");
        return;
      }
      tab.opener = null;
      tab.location.href = webUrl;
    },
    (error: unknown) => {
      tab?.close();
      failed(error);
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
