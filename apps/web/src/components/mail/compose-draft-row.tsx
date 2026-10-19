import type { ComposeDraft } from "@avazal/schema/mail-ai";
import { MailLink } from "@/components/mail/mail-link";
import { summarizeCompose } from "@/mail/compose-summary";
import { listTime } from "@/mail/mail-time";

export function ComposeDraftRow({
  draft,
  focused,
  now,
  selected,
}: {
  readonly draft: ComposeDraft;
  readonly focused: boolean;
  readonly now: Date;
  readonly selected: boolean;
}) {
  const summary = summarizeCompose(draft);
  return (
    <MailLink
      aria-current={selected ? "true" : undefined}
      className="flex flex-col gap-[3px] rounded-lg px-3 py-2.5 transition-colors duration-100 hover:bg-selected/60 data-focused:bg-selected"
      data-focused={focused || undefined}
      data-thread={draft.id}
      go={{ compose: draft.id }}
    >
      <span className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2">
          <span className="size-1.5 shrink-0" />
          <span className="truncate font-medium text-[13px] text-ink-secondary leading-4">
            {summary.to}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <span className="flex h-[18px] items-center rounded-[5px] px-1.5 text-[11px] text-brand-text leading-3 shadow-[inset_0_0_0_1px_var(--ring-line)]">
            Draft
          </span>
          <span className="text-ink-muted text-xs tabular-nums leading-4">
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
    </MailLink>
  );
}
