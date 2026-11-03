import { useChatDirectory } from "@/components/chat/chat-context";
import { ProviderMark } from "@/components/chat/provider-mark";
import { SourceMark } from "@/components/shell/source-mark";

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
