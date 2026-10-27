import { Button } from "@avazal/ui/components/button";
import { type LinkTarget, useOpenLink } from "@/chat/provider-links";
import { useChatDirectory } from "@/components/chat/chat-context";

export function IntroLinkOut({
  label,
  to,
}: {
  readonly label: string;
  readonly to: LinkTarget;
}) {
  const { capabilities } = useChatDirectory();
  const open = useOpenLink();
  if (!capabilities?.linkOut) {
    return null;
  }
  return (
    <Button onClick={() => open(to)} size="mail" variant="line">
      {label} <span className="text-ink-subtle">↗</span>
    </Button>
  );
}
