import type { ThreadDetail } from "@avazal/schema/mail/ai";
import { RingSpinner } from "@avazal/ui/components/feedback/ring-spinner";
import { cn } from "@avazal/ui/lib/utils";
import { DraftRetryActions } from "@/components/mail/drafts/draft-retry-actions";
import { DraftShell } from "@/components/mail/drafts/draft-shell";
import { firstName } from "@/mail/compose/recipients/addresses";
import { replyName } from "@/mail/drafts/draft-view";

const BAR =
  "h-2.25 max-w-full rounded-full bg-linear-to-r from-alpha-8 to-transparent";

export function DraftWriting({
  detail,
  onRetry,
  slow,
}: {
  readonly detail: ThreadDetail;
  readonly onRetry: () => void;
  readonly slow: boolean;
}) {
  return (
    <DraftShell
      action={
        slow ? (
          <DraftRetryActions
            note="This is taking longer than usual"
            onRetry={onRetry}
          />
        ) : null
      }
      detail={detail}
      note="Drafting…"
    >
      <div aria-busy>
        <p className="flex items-center gap-2 text-ink-muted text-sm leading-5.25">
          <RingSpinner className="text-ink" size={14} strokeWidth={2} />
          Writing a reply to {firstName(replyName(detail))}…
        </p>
        <div aria-hidden className="mt-2 flex flex-col gap-2 pl-5.5">
          <div className={cn(BAR, "w-140")} />
          <div className={cn(BAR, "w-105")} />
        </div>
      </div>
    </DraftShell>
  );
}
