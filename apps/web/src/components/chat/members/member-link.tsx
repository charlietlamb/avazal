import type { ExternalId } from "@avazal/schema/chat/ids";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { profileSearch } from "@/chat/search/chat-search-patches";

export function MemberLink({
  children,
  className,
  label,
  memberId,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly label?: string;
  readonly memberId: ExternalId;
}) {
  return (
    <Link
      aria-label={label}
      className={cn(
        `cursor-pointer rounded-xs underline-offset-2 outline-none hover:underline ${FOCUS_RING}`,
        className
      )}
      data-member-link={memberId}
      search={profileSearch(memberId)}
      to="."
    >
      {children}
    </Link>
  );
}
