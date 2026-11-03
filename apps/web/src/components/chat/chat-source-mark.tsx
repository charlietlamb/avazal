import { type LinkTarget, useOpenLink } from "@/chat/provider-links";
import { useChatDirectory } from "@/components/chat/chat-context";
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
