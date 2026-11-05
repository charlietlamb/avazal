import type { ComposeDraft } from "@avazal/schema/mail-ai";
import { cn } from "@avazal/ui/lib/utils";
import { MailRow } from "@/components/mail/mail-row";
import { RowFace } from "@/components/mail/row-face";
import { RowSquare } from "@/components/mail/row-square";
import { RowTime } from "@/components/mail/row-time";
import { ContactAvatar } from "@/contacts/contact-avatar";
import { parseAddress } from "@/mail/addresses";
import { composeInput } from "@/mail/compose-saver";
import { summarizeCompose } from "@/mail/compose-summary";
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
      <RowSquare tab={null} />
      {recipient === null ? (
        <span
          aria-hidden
          className="flex size-4.5 shrink-0 items-center justify-center rounded-tile bg-avatar-gray font-semibold text-3xs text-avatar-gray-foreground leading-3"
        >
          ?
        </span>
      ) : (
        <ContactAvatar
          className="rounded-tile"
          email={recipient.email}
          name={recipient.name || recipient.email}
          size={18}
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
      <RowTime>{rowTime(draft.updatedAt, now)}</RowTime>
    </MailRow>
  );
}
