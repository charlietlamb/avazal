import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import { detailsSearch } from "@/chat/search/chat-search-patches";

export function MemberStack({ memberCount }: { readonly memberCount: number }) {
  return (
    <Link
      className={cn(
        "ml-0.5 @max-sm/conversation-bar:hidden shrink-0 rounded-xs text-ink-muted text-label tabular-nums leading-5 outline-none hover:text-ink-secondary",
        FOCUS_RING
      )}
      search={detailsSearch("members")}
      to="."
    >
      {memberCount} {memberCount === 1 ? "member" : "members"}
    </Link>
  );
}
