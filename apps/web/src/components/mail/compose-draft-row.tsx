import type { ComposeDraft } from "@avazal/schema/mail-ai";
import { tagVariants } from "@avazal/ui/lib/tag-variants";
import { ListRow } from "@/components/mail/list-row";
import { RowLabels } from "@/components/mail/row-labels";
import { composeInput } from "@/mail/compose-saver";
import { summarizeCompose } from "@/mail/compose-summary";
import { listTime } from "@/mail/mail-time";

export function ComposeDraftRow({
  draft,
  cursorShown,
  now,
  selected,
}: {
  readonly draft: ComposeDraft;
  readonly cursorShown: boolean;
  readonly now: Date;
  readonly selected: boolean;
}) {
  const summary = summarizeCompose(composeInput(draft));
  return (
    <ListRow
      cursorShown={cursorShown}
      go={{ compose: draft.id }}
      id={draft.id}
      selected={selected}
    >
      <span className="flex h-4 items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2">
          <span className="size-1.5 shrink-0" />
          <span className="truncate font-medium text-[13px] text-ink-secondary leading-4">
            {summary.to}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <span
            className={tagVariants({
              className: "text-brand-text",
              size: "xs",
            })}
          >
            Draft
          </span>
          <RowLabels labels={[]} />
          <span className="min-w-10 text-right text-ink-muted text-xs tabular-nums leading-4">
            {listTime(draft.updatedAt, now)}
          </span>
        </span>
      </span>
      <span className="truncate pl-3.5 text-[13px] text-ink-secondary leading-[18px]">
        {summary.subject}
      </span>
      <span className="truncate pl-3.5 text-ink-faint text-xs leading-4">
        {summary.preview}
      </span>
    </ListRow>
  );
}
