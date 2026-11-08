import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { type LinkTarget, useOpenLink } from "@/chat/connect/provider-links";
import { ArrowOutIcon } from "@/components/chat/chat-icons";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function LinkOutLabel({
  className,
  prefix = "Open in",
  to,
}: {
  readonly className?: string;
  readonly prefix?: string;
  readonly to?: LinkTarget;
}) {
  const { capabilities } = useChatDirectory();
  const open = useOpenLink();
  const linkOut = capabilities?.linkOut ?? null;
  if (linkOut === null) {
    return null;
  }
  const classes = cn(
    "inline-flex items-center gap-1 text-ink-subtle",
    className
  );
  const content = (
    <>
      {prefix} {linkOut.label}
      <ArrowOutIcon />
    </>
  );
  if (to === undefined) {
    return <span className={classes}>{content}</span>;
  }
  return (
    <button
      className={cn(
        classes,
        `rounded-xs outline-none hover:text-ink ${FOCUS_RING}`
      )}
      onClick={() => open(to)}
      type="button"
    >
      {content}
    </button>
  );
}
