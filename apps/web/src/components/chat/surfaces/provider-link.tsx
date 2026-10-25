import type { ProviderLink } from "@avazal/schema/chat-surfaces";
import { buttonVariants } from "@avazal/ui/lib/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { useChatDirectory } from "@/components/chat/chat-context";

export const LINE_BUTTON = buttonVariants({ variant: "line", size: "mail-sm" });

const QUIET_LINK =
  "inline-flex shrink-0 items-center font-medium text-ink-muted text-xs outline-none hover:text-ink-secondary focus-visible:text-ink";

export function ProviderLinkOut({
  children,
  className,
  link,
  look = "button",
}: {
  readonly children?: ReactNode;
  readonly className?: string;
  readonly link: ProviderLink | null;
  readonly look?: "button" | "quiet";
}) {
  const { capabilities } = useChatDirectory();
  const label = capabilities?.linkOut?.label ?? null;
  if (link === null || label === null) {
    return null;
  }
  const text = children ?? `Open in ${label} ↗`;
  if (look === "quiet") {
    return (
      <a
        className={cn(QUIET_LINK, className)}
        href={link.webUrl}
        rel="noreferrer"
        target="_blank"
      >
        {text}
      </a>
    );
  }
  return (
    <a
      className={cn(LINE_BUTTON, className)}
      href={link.webUrl}
      rel="noreferrer"
      target="_blank"
    >
      {text}
    </a>
  );
}
