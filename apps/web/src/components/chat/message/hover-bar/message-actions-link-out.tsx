import { firstButtons } from "@/chat/app-content/app-content";
import { appBlocksOf } from "@/chat/app-content/decoders";
import { LinkOutLabel } from "@/components/chat/link-out-label";
import { hasAppBlocks } from "@/components/chat/message/layout/message-payload";
import { useMessage } from "@/components/chat/message/message-context";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function MessageActionsLinkOut() {
  const { message } = useMessage().state;
  const { capabilities } = useChatDirectory();
  const linksOut =
    hasAppBlocks(message) && firstButtons(appBlocksOf(message)) !== null;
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
