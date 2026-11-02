import { useShortAge } from "@avazal/ui/hooks/use-relative-time";
import { cn } from "@avazal/ui/lib/utils";
import type { RecentChangeRequest } from "@/change-requests/recent-change-requests";

export function ChangeRequestRow({
  current,
  request,
}: {
  readonly current: boolean;
  readonly request: RecentChangeRequest;
}) {
  const age = useShortAge(request.createdAt);
  return (
    <a
      className={cn(
        "flex h-8 items-center gap-2.5 rounded-md px-2 text-sm hover:bg-selected",
        current && "bg-selected"
      )}
      href={request.sessionUrl}
      rel="noreferrer"
      target="_blank"
    >
      <span
        className={cn(
          "min-w-0 flex-1 truncate",
          current ? "text-ink" : "text-ink-body"
        )}
      >
        {request.title}
      </span>
      <span className="w-28 shrink-0 text-right text-ink-muted text-xs">
        {current ? "Open session ↗" : age}
      </span>
    </a>
  );
}
