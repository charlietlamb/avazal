import { useShortAge } from "@avazal/ui/hooks/use-relative-time";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import type { RecentChangeRequest } from "@/change-requests/recent-change-requests";
import { ArrowOutIcon } from "@/components/chat/chat-icons";

const LANE = "w-12 shrink-0 justify-end text-xs leading-4";

export function ChangeRequestRow({
  request,
}: {
  readonly request: RecentChangeRequest;
}) {
  const age = useShortAge(request.createdAt);
  return (
    <a
      className={cn(
        "group/row flex h-8 items-center gap-2.5 rounded-md px-2 text-label outline-none transition-colors hover:bg-menu-selected focus-visible:bg-menu-selected",
        FOCUS_RING
      )}
      href={request.sessionUrl}
      rel="noreferrer"
      target="_blank"
      title={request.title}
    >
      <span className="min-w-0 flex-1 truncate text-ink-body group-hover/row:text-ink group-focus-visible/row:text-ink">
        {request.title}
      </span>
      <span
        className={cn(
          LANE,
          "flex text-ink-faint group-hover/row:hidden group-focus-visible/row:hidden"
        )}
      >
        {age}
      </span>
      <span
        className={cn(
          LANE,
          "hidden items-center gap-1 text-ink-muted group-hover/row:flex group-focus-visible/row:flex"
        )}
      >
        Open
        <ArrowOutIcon />
      </span>
    </a>
  );
}
