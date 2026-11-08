import type { Workspace } from "@avazal/schema/chat/chat";
import type { ConfirmCopy } from "@/chat/channels/channel-copy";
import { PROVIDER_LABEL } from "@/chat/connect/provider-display";

export const disconnectCopy = (
  workspace: Pick<Workspace, "name" | "provider">
): ConfirmCopy => ({
  title: `Disconnect ${workspace.name}?`,
  description: `Avazal stops syncing ${workspace.name} and deletes its messages and files from Avazal. ${PROVIDER_LABEL[workspace.provider]} is untouched.`,
  confirmLabel: "Disconnect",
});
