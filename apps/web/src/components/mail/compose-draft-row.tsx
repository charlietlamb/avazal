import type { ComposeDraft } from "@avazal/schema/mail-ai";
import { cn } from "@avazal/ui/lib/utils";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import { ListRow } from "@/components/mail/list-row";
import { RowSquare } from "@/components/mail/row-square";
import { parseAddress } from "@/mail/addresses";
import { composeInput } from "@/mail/compose-saver";
import { summarizeCompose } from "@/mail/compose-summary";
import { rowTime } from "@/mail/mail-time";

export function ComposeDraftRow({
  draft,
  cursorShown,
  first = false,
  now,
  selected,
}: {
  readonly draft: ComposeDraft;
  readonly cursorShown: boolean;
  readonly first?: boolean;
  readonly now: Date;
  readonly selected: boolean;
}) {
  const input = composeInput(draft);
  const summary = summarizeCompose(input);
  const [firstTo] = input.to;
  const recipient = firstTo === undefined ? null : parseAddress(firstTo);
  return (
    <ListRow
      cursorShown={cursorShown}
      design="row"
      first={first}
      go={{ compose: draft.id }}
      id={draft.id}
      selected={selected}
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
        <span className="min-w-0 flex-1 truncate text-ink-faint text-label leading-4">
          {summary.preview}
        </span>
      </span>
      <span className="w-14 shrink-0 text-right text-ink-faint text-xs leading-4">
        {rowTime(draft.updatedAt, now)}
      </span>
    </ListRow>
  );
}
