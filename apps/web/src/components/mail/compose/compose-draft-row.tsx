import type { ComposeDraft } from "@avazal/schema/mail/ai";
import { cn } from "@avazal/ui/lib/utils";
import { RowChipLane } from "@/components/mail/list/rows/row-chip-lane";
import { RowTime } from "@/components/mail/list/rows/row-time";
import { RowFace } from "@/components/mail/row-face/row-face";
import { MailRow } from "@/components/mail/shell/mail-row";
import { ContactAvatar } from "@/contacts/contact-avatar";
import { composeInput } from "@/mail/compose/compose-saver";
import { summarizeCompose } from "@/mail/compose/compose-summary";
import { parseAddress } from "@/mail/compose/recipients/addresses";
import { rowTime } from "@/mail/mail-time";

export function ComposeDraftRow({
  draft,
  now,
}: {
  readonly draft: ComposeDraft;
  readonly now: Date;
}) {
  const input = composeInput(draft);
  const summary = summarizeCompose(input);
  const [firstTo] = input.to;
  const recipient = firstTo === undefined ? null : parseAddress(firstTo);
  return (
    <MailRow
      go={{ compose: draft.id }}
      id={draft.id}
      label={`${summary.to}, ${summary.subject}`}
    >
      {recipient === null ? (
        <span
          aria-hidden
          className="flex size-5 shrink-0 items-center justify-center rounded-item bg-avatar-gray font-semibold text-3xs text-avatar-gray-foreground leading-3"
        >
          ?
        </span>
      ) : (
        <ContactAvatar
          className="rounded-item font-semibold"
          email={recipient.email}
          name={recipient.name || recipient.email}
          size={20}
        />
      )}
      <RowFace.Name
        className={cn(
          "font-medium",
          recipient === null ? "text-ink-subtle" : "text-ink-muted"
        )}
      >
        {summary.to}
      </RowFace.Name>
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
      <RowTime>{rowTime(draft.updatedAt, now)}</RowTime>
    </MailRow>
  );
}
