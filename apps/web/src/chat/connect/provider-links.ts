import type { ConversationId } from "@avazal/schema/chat/ids";
import type { ProviderLink } from "@avazal/schema/providers/link";
import { toast } from "@avazal/ui/components/toast/show-toast";
import {
  fetchConversationLink,
  fetchWorkspaceLink,
} from "@/chat/api/provider-link-api";
import { failureReason } from "@/chat/composer/sending/send-failure";
import {
  useChatDirectory,
  useServiceName,
} from "@/components/chat/shell/chat-context";
import { desktop } from "@/lib/desktop/desktop";
import { openOutside } from "@/lib/links/open-outside";

export type LinkTarget = ConversationId | "workspace";

export const urlLink = (url: string): ProviderLink => ({
  appUrl: url,
  webUrl: url,
});

const failed = (error: unknown) => console.error("Open link failed", error);

export const openProviderLink = (link: ProviderLink) => {
  if (desktop === null) {
    openOutside(link.webUrl);
  } else {
    desktop.invoke("openSlack", link.appUrl).catch(failed);
  }
};

export const openExternal = (
  resolve: () => Promise<ProviderLink>,
  service: string
) => {
  const retry = () => openExternal(resolve, service);
  const report = (error: unknown) =>
    toast.error({
      id: "open-link",
      title: "Couldn't open the link",
      detail: failureReason(error, service),
      action: { label: "Retry", run: retry },
    });
  if (desktop !== null) {
    resolve().then(openProviderLink, report);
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
      report(error);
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
