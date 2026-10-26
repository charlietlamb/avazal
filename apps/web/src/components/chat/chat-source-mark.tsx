import type { ChatMessage } from "@avazal/schema/chat-message";
import { type LinkTarget, useOpenLink } from "@/chat/provider-links";
import { useChatDirectory } from "@/components/chat/chat-context";
import { useMessageActions } from "@/components/chat/message-actions-context";
import { ProviderMark } from "@/components/chat/provider-mark";
import { SourceMark } from "@/components/shell/source-mark";

export function ChatSourceMark({
  className,
  name = null,
  to,
}: {
  readonly className?: string;
  readonly name?: string | null;
  readonly to: LinkTarget;
}) {
  const { capabilities, provider } = useChatDirectory();
  const open = useOpenLink();
  const service = capabilities?.linkOut?.label ?? null;
  if (service === null || provider === null) {
    return null;
  }
  return (
    <SourceMark
      className={className}
      label={name === null ? `Open ${service}` : `Open ${name} in ${service}`}
      onOpen={() => open(to)}
    >
      <ProviderMark className="size-3" provider={provider} />
    </SourceMark>
  );
}

export function MessageSourceMark({
  className,
  noun = "message",
  onOpen,
}: {
  readonly className: string;
  readonly noun?: string;
  readonly onOpen: () => void;
}) {
  const { capabilities, provider } = useChatDirectory();
  const service = capabilities?.linkOut?.label ?? null;
  if (service === null || provider === null) {
    return null;
  }
  return (
    <SourceMark
      className={className}
      label={`Open ${noun} in ${service}`}
      onOpen={onOpen}
    >
      <ProviderMark className="size-3.5" provider={provider} />
    </SourceMark>
  );
}

export function ThreadSourceMark({ root }: { readonly root: ChatMessage }) {
  const value = useMessageActions();
  if (value === null) {
    return null;
  }
  return (
    <MessageSourceMark
      className="size-5"
      noun="thread"
      onOpen={() => value.actions.openInProvider(root)}
    />
  );
}
