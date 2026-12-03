import type { ComposeDraft } from "@avazal/schema/mail/ai";
import { RecipientFace } from "@/components/mail/list/rows/recipient-face";
import { RowChipLane } from "@/components/mail/list/rows/row-chip-lane";
import { RowTime } from "@/components/mail/list/rows/row-time";
import { RowFace } from "@/components/mail/row-face/row-face";
import { MailRow } from "@/components/mail/shell/mail-row";
import { composeInput } from "@/mail/compose/compose-saver";
import { summarizeCompose } from "@/mail/compose/compose-summary";
import { parseAddress } from "@/mail/compose/recipients/addresses";
import { clock12 } from "@avazal/ui/lib/time/time-label";

export function ComposeDraftRow({
  draft,
  now,
}: {
  readonly draft: ComposeDraft;
  readonly now: Date;
}) {
  const input = composeInput(draft);
  const summary = summarizeCompose(input);
  return (
    <MailRow
      go={{ compose: draft.id }}
      id={draft.id}
      label={`${summary.to}, ${summary.subject}`}
    >
      <RecipientFace recipients={input.to.map(parseAddress)} />
      <RowFace.Summary>
        <RowFace.Subject
          className={
            draft.subject.trim() ? "text-ink-muted" : "text-ink-subtle"
          }
        >
          {summary.subject}
        </RowFace.Subject>
        <RowFace.Preview>{summary.preview}</RowFace.Preview>
      </RowFace.Summary>
      <RowChipLane />
      <RowTime>{clock12(draft.updatedAt)}</RowTime>
    </MailRow>
  );
}
