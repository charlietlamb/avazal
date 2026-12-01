import type { ThreadDetail } from "@avazal/schema/mail/ai";
import { DraftRetryActions } from "@/components/mail/drafts/draft-retry-actions";
import { DraftShell } from "@/components/mail/drafts/draft-shell";

export function DraftFailed({
  detail,
  onRetry,
}: {
  readonly detail: ThreadDetail;
  readonly onRetry: () => void;
}) {
  return (
    <DraftShell
      action={
        <DraftRetryActions note="Couldn't draft this one" onRetry={onRetry} />
      }
      detail={detail}
      note={null}
    >
      <p className="min-h-5.25 text-ink-subtle text-sm leading-5.25">
        Write a reply…
      </p>
    </DraftShell>
  );
}
