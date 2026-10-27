import type { ComposeDraft } from "@avazal/schema/mail-ai";
import { List } from "@avazal/ui/components/list";
import { cn } from "@avazal/ui/lib/utils";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import { MailRow } from "@/components/mail/mail-row";
import { RowSquare } from "@/components/mail/row-square";
import { RowTime } from "@/components/mail/row-time";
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
          size="row"
        />
      )}
      <span
        className={cn(
          "w-40 shrink-0 truncate font-medium text-label leading-4",
          recipient === null ? "text-ink-subtle" : "text-ink-muted"
        )}
      >
        {summary.to}
      </span>
      <span className="flex min-w-0 flex-1 gap-1.5 overflow-clip">
        <span
          className={cn(
            "shrink-0 font-medium text-label leading-4",
            draft.subject.trim() ? "text-ink-muted" : "text-ink-subtle"
          )}
        >
          {summary.subject}
        </span>
        <List.Text className="text-ink-faint leading-4">
          {summary.preview}
        </List.Text>
      </span>
      <RowTime>{rowTime(draft.updatedAt, now)}</RowTime>
    </MailRow>
  );
}
