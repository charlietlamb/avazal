import type { ConversationId } from "@avazal/schema/chat-ids";
import { useOpenLink } from "@/chat/provider-links";
import { useChatDirectory } from "@/components/chat/chat-context";
import { PlusSmallIcon } from "@/components/chat/surfaces/surface-icons";

export function AddTabButton({ to }: { readonly to: ConversationId }) {
  const linkOut = useChatDirectory().capabilities?.linkOut ?? null;
  const open = useOpenLink();
  if (linkOut === null) {
    return null;
  }
  return (
    <button
      aria-label={`Add a tab in ${linkOut.label}`}
      className="-ml-2.5 flex size-5.5 shrink-0 items-center justify-center rounded-sm text-ink-faint outline-none hover:bg-alpha-4 hover:text-ink-secondary focus-visible:ring-2 focus-visible:ring-ring/30 [&_svg]:size-3"
      onClick={() => open(to)}
      title={`Add a tab in ${linkOut.label}`}
      type="button"
    >
      <PlusSmallIcon />
    </button>
  );
}
