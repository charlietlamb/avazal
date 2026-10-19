import type { ThreadDraftSummary } from "@avazal/schema/mail-ai";
import { draftTagLabel } from "@/mail/draft-body";

const SHOWN = new Set<ThreadDraftSummary["status"]>(["Ready", "Stale"]);

export function RowDraftTag({
  draft,
}: {
  readonly draft: ThreadDraftSummary | undefined;
}) {
  if (!(draft && SHOWN.has(draft.status))) {
    return null;
  }
  const label = draftTagLabel(draft.gaps);
  return (
    <span className="flex h-[18px] shrink-0 items-center gap-1 rounded-[5px] px-1.5 text-[11px] text-ink-muted leading-3 shadow-[inset_0_0_0_1px_var(--ring-line)]">
      {label.tag}
      {label.gaps ? (
        <>
          <span aria-hidden className="text-ink-ghost">
            ·
          </span>
          <span className="text-brand-text">{label.gaps}</span>
        </>
      ) : null}
    </span>
  );
}
