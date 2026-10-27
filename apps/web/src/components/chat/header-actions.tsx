import { iconButtonVariants } from "@avazal/ui/lib/icon-button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { preferencesSearch } from "@/chat/chat-view";
import { BellIcon, BellOffIcon } from "@/components/chat/chat-icons";
import { HeaderMoreButton } from "@/components/chat/header-more-button";

export function HeaderActions({
  bell = true,
  button = iconButtonVariants({ size: "xs", variant: "faint" }),
  label,
  more,
  muted = false,
}: {
  readonly bell?: boolean;
  readonly button?: string;
  readonly label: string;
  readonly more?: ReactNode;
  readonly muted?: boolean;
}) {
  return (
    <>
      {bell ? (
        <Link
          aria-label={muted ? "Notifications, muted" : "Notifications"}
          className={cn(button, muted && "bg-alpha-4 text-ink-secondary")}
          search={preferencesSearch("notifications")}
          to="."
        >
          {muted ? <BellOffIcon /> : <BellIcon />}
        </Link>
      ) : null}
      {more ?? <HeaderMoreButton className={button} label={label} />}
    </>
  );
}
