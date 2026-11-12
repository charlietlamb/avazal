import type { DraftBefore, ThreadDetail } from "@avazal/schema/mail/ai";
import { Button } from "@avazal/ui/components/buttons/button";
import { useMutation } from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { staleNote } from "@/mail/drafts/draft-view";
import { useMailActions } from "@/mail/threads/mail-actions";

export function StaleBanner({
  before,
  detail,
  now,
  onRegenerate,
}: {
  readonly before: DraftBefore;
  readonly detail: ThreadDetail;
  readonly now: Date;
  readonly onRegenerate: () => void;
}) {
  const { drafts } = useMailActions();
  const keep = useMutation({
    mutationFn: drafts.keep,
    meta: INLINE_ERRORS,
  });
  const draftId = detail.draft?.id;
  return (
    <div className="flex min-h-10 shrink-0 items-center gap-2.5 border-warning-border border-b bg-warning-surface py-1.5 pr-2.5 pl-3.5">
      <span
        aria-hidden
        className="size-1.5 shrink-0 rounded-full bg-category-needs-reply"
      />
      <p className="min-w-0 flex-1 truncate text-label text-warning-ink leading-4">
        {keep.isError ? "Couldn't keep this draft. " : null}
        {staleNote(before, now)}
      </p>
      <Button
        className="shrink-0"
        onClick={onRegenerate}
        size="mail-sm"
        variant="brand"
      >
        Update draft
      </Button>
      <Button
        className="shrink-0 px-2 font-normal text-warning-action hover:bg-transparent hover:text-warning-ink"
        disabled={keep.isPending || !draftId}
        onClick={() => draftId && keep.mutate(draftId)}
        size="mail-sm"
        variant="ghost"
      >
        Keep
      </Button>
    </div>
  );
}
