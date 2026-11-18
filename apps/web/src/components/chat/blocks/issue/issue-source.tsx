import { clock12, dayLabel } from "@avazal/ui/lib/time/time-label";
import type { AppIssue } from "@/chat/app-content/app-content";
import { LinkOutLabel } from "@/components/chat/link-out-label";
import { useMessageTarget } from "@/components/chat/message/message-context";
import { LinkFavicon } from "@/components/chat/rich/links/link-favicon";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function IssueSource({ issue }: { readonly issue: AppIssue }) {
  const { now } = useChatDirectory();
  const at = useMessageTarget()?.message.sentAt ?? null;
  const rest = [
    issue.shortId,
    at === null ? null : `${dayLabel(at, now)} at ${clock12(at)}`,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className="flex h-5 min-w-0 items-center gap-1.5 text-xs">
      {issue.project === null ? null : (
        <>
          {issue.project.url === null ? null : (
            <LinkFavicon url={issue.project.url} />
          )}
          <a
            className="shrink-0 text-ink-muted hover:underline"
            href={issue.project.url ?? undefined}
            rel="noreferrer"
            target="_blank"
          >
            {issue.project.name}
          </a>
        </>
      )}
      {rest === "" ? null : (
        <span className="truncate text-ink-subtle">
          {issue.project === null ? rest : `· ${rest}`}
        </span>
      )}
      {issue.controls.length === 0 ? null : (
        <LinkOutLabel className="ml-auto shrink-0" prefix="Actions open in" />
      )}
    </div>
  );
}
