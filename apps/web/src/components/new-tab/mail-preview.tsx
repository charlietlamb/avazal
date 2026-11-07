import type { ThreadDetail } from "@avazal/schema/mail/ai";
import { cn } from "@avazal/ui/lib/utils";
import {
  PREVIEW,
  PREVIEW_TEXT,
  PREVIEW_TITLE,
} from "@/components/new-tab/recent-card";
import { displaySubject } from "@/mail/threads/thread-row-text";

export function MailPreview({
  detail,
}: {
  readonly detail: ThreadDetail | undefined;
}) {
  const last = detail?.messages.at(-1);
  return (
    <span className={cn(PREVIEW, "gap-1.5")}>
      {detail === undefined ? null : (
        <>
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="shrink-0 font-semibold text-ink-body text-xs leading-4">
              {last?.from || detail.thread.from}
            </span>
            {last?.to ? (
              <span className="min-w-0 truncate text-[11px] text-ink-subtle leading-3.5">
                to {last.to}
              </span>
            ) : null}
          </span>
          <span className={PREVIEW_TITLE}>
            {displaySubject(detail.thread.subject)}
          </span>
          <span className={PREVIEW_TEXT}>{detail.thread.snippet}</span>
        </>
      )}
    </span>
  );
}
