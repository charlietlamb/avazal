import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { useOpenLink } from "@/chat/connect/provider-links";
import { FileIcon } from "@/components/chat/chat-icons";
import { LinkOutLabel } from "@/components/chat/link-out-label";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function TemplateLinkRow() {
  const { capabilities } = useChatDirectory();
  const open = useOpenLink();
  if (!capabilities?.linkOut) {
    return null;
  }
  return (
    <button
      className={cn(
        "flex h-7 shrink-0 items-center gap-2 rounded-md px-2 text-left shadow-hairline outline-none hover:bg-alpha-4",
        FOCUS_RING
      )}
      onClick={() => open("workspace")}
      type="button"
    >
      <FileIcon className="size-3.5 shrink-0 text-ink-muted" />
      <span className="flex-1 font-medium text-ink-secondary text-label leading-4">
        Start from a template
      </span>
      <LinkOutLabel className="text-2xs leading-3.5 [&_svg]:size-2.5" />
    </button>
  );
}
