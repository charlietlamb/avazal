import {
  useChatDirectory,
  useServiceLabel,
} from "@/components/chat/chat-context";
import { ProviderMark } from "@/components/chat/provider-mark";
import { SourceMark } from "@/components/shell/source-mark";

export function ProviderSourceMark({
  className,
  label,
  markClassName,
  onOpen,
}: {
  readonly className?: string;
  readonly label: (service: string) => string;
  readonly markClassName: string;
  readonly onOpen: () => void;
}) {
  const { provider } = useChatDirectory();
  const service = useServiceLabel();
  if (service === null || provider === null) {
    return null;
  }
  return (
    <SourceMark className={className} label={label(service)} onOpen={onOpen}>
      <ProviderMark className={markClassName} provider={provider} />
    </SourceMark>
  );
}
