import type { ThreadDraftSummary } from "@avazal/schema/mail-ai";
import { tagVariants } from "@avazal/ui/lib/tag-variants";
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
    <span className={tagVariants({ className: "text-ink-muted", size: "xs" })}>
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
