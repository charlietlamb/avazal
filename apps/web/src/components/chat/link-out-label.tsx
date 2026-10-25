import { cn } from "@avazal/ui/lib/utils";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ArrowOutIcon } from "@/components/chat/chat-icons";

export function LinkOutLabel({
  className,
  prefix = "Open in",
}: {
  readonly className?: string;
  readonly prefix?: string;
}) {
  const { capabilities } = useChatDirectory();
  const linkOut = capabilities?.linkOut ?? null;
  if (linkOut === null) {
    return null;
  }
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-ink-subtle",
        className
      )}
    >
      {prefix} {linkOut.label}
      <ArrowOutIcon />
    </span>
  );
}
