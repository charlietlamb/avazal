import {
  useChatDirectory,
  useServiceLabel,
} from "@/components/chat/shell/chat-context";
import { ProviderMark } from "@/components/chat/sources/provider-mark";
import { SourceMark } from "@/components/shell/source-mark";

export function ProviderSourceMark({
  className,
  label,
  markClassName,
  onOpen,
  side,
}: {
  readonly className?: string;
  readonly label: (service: string) => string;
  readonly markClassName: string;
  readonly onOpen: () => void;
  readonly side?: "bottom" | "top";
}) {
  const { provider } = useChatDirectory();
  const service = useServiceLabel();
  if (service === null || provider === null) {
    return null;
  }
  return (
    <SourceMark
      className={className}
      label={label(service)}
      onOpen={onOpen}
      side={side}
    >
      <ProviderMark className={markClassName} provider={provider} />
    </SourceMark>
  );
}
