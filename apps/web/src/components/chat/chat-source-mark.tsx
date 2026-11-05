import { type LinkTarget, useOpenLink } from "@/chat/provider-links";
import { ProviderSourceMark } from "@/components/chat/provider-source-mark";

export function ChatSourceMark({
  className,
  name = null,
  to,
}: {
  readonly className?: string;
  readonly name?: string | null;
  readonly to: LinkTarget;
}) {
  const open = useOpenLink();
  return (
    <ProviderSourceMark
      className={className}
      label={(service) =>
        name === null ? `Open ${service}` : `Open ${name} in ${service}`
      }
      markClassName="size-3"
      onOpen={() => open(to)}
    />
  );
}
