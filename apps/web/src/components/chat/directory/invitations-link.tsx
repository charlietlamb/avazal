import { EnvelopeSimpleIcon } from "@phosphor-icons/react";
import { useOpenLink } from "@/chat/provider-links";
import {
  useChatDirectory,
  useServiceLabel,
} from "@/components/chat/chat-context";
import { ArrowOutIcon } from "@/components/chat/chat-icons";

export function InvitationsLink() {
  const { workspaceId } = useChatDirectory();
  const open = useOpenLink();
  const provider = useServiceLabel();
  if (provider === null || workspaceId === null) {
    return null;
  }
  return (
    <button
      aria-label={`Invitations in ${provider}`}
      className="flex h-8 shrink-0 items-center gap-1 font-medium text-ink-faint text-xs leading-4 outline-none hover:text-ink-muted focus-visible:text-ink"
      onClick={() => open("workspace")}
      type="button"
    >
      <EnvelopeSimpleIcon aria-hidden="true" className="size-3.5" />
      Invitations
      <ArrowOutIcon className="size-2.25 text-ink-subtle" />
    </button>
  );
}
