import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { cn } from "@avazal/ui/lib/utils";
import { useOpenLink } from "@/chat/provider-links";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ArrowOutIcon, FileIcon } from "@/components/chat/chat-icons";

export function TemplateLinkRow() {
  const { capabilities } = useChatDirectory();
  const open = useOpenLink();
  const linkOut = capabilities?.linkOut ?? null;
  if (linkOut === null) {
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
      <span className="inline-flex items-center gap-1 text-2xs text-ink-subtle leading-3.5 [&_svg]:size-2.5">
        Open in {linkOut.label}
        <ArrowOutIcon />
      </span>
    </button>
  );
}
