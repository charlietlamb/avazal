import { firstButtons } from "@/chat/app-content/app-content";
import { appBlocksOf } from "@/chat/app-content/decoders";
import { isOwnApp } from "@/components/chat/block-actions";
import { useChatDirectory } from "@/components/chat/chat-context";
import { LinkOutLabel } from "@/components/chat/link-out-label";
import { useMessage } from "@/components/chat/message/message-context";
import { hasAppBlocks } from "@/components/chat/message/message-payload";

export function MessageActionsLinkOut() {
  const { message } = useMessage().state;
  const { capabilities, ownAppId } = useChatDirectory();
  const linksOut =
    hasAppBlocks(message) &&
    !isOwnApp(message, ownAppId) &&
    firstButtons(appBlocksOf(message)) !== null;
  if (!(linksOut && capabilities?.linkOut)) {
    return null;
  }
  return (
    <span className="flex min-w-0 items-center gap-1 truncate text-ink-subtle text-xs">
      <span>·</span>
      <LinkOutLabel prefix="Actions open in" />
    </span>
  );
}
