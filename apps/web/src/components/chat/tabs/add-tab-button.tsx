import type { ConversationId } from "@avazal/schema/chat/ids";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { PlusIcon } from "@phosphor-icons/react";
import { useOpenLink } from "@/chat/connect/provider-links";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function AddTabButton({ to }: { readonly to: ConversationId }) {
  const linkOut = useChatDirectory().capabilities?.linkOut ?? null;
  const open = useOpenLink();
  if (linkOut === null) {
    return null;
  }
  return (
    <button
      aria-label={`Add a tab in ${linkOut.label}`}
      className={cn(
        "flex size-5.5 shrink-0 items-center justify-center rounded-sm text-ink-faint outline-none hover:bg-alpha-4 hover:text-ink-secondary",
        FOCUS_RING,
        "[&_svg]:size-3"
      )}
      onClick={() => open(to)}
      title={`Add a tab in ${linkOut.label}`}
      type="button"
    >
      <PlusIcon aria-hidden="true" weight="bold" />
    </button>
  );
}
