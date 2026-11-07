import type { ProviderLink } from "@avazal/schema/providers/link";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { useServiceLabel } from "@/components/chat/shell/chat-context";
import { ProviderAnchor } from "@/components/chat/surfaces/provider-anchor";

const LINE_BUTTON = buttonVariants({ variant: "line", size: "mail-sm" });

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
  const label = useServiceLabel();
  if (link === null || label === null) {
    return null;
  }
  const text = children ?? `Open in ${label} ↗`;
  return (
    <ProviderAnchor
      className={cn(look === "quiet" ? QUIET_LINK : LINE_BUTTON, className)}
      link={link}
    >
      {text}
    </ProviderAnchor>
  );
}
