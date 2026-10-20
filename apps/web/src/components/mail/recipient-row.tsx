import { type KeyboardEvent, type ReactNode, type Ref, useId } from "react";
import { RecipientChip } from "@/components/mail/recipient-chip";
import type { Address } from "@/mail/addresses";
import { recipientKeyAction } from "@/mail/compose-recipients";
import { unknownRecipient } from "@/mail/compose-send";

export function RecipientRow({
  autoFocus = false,
  contacts,
  inputRef,
  label,
  onRecipients,
  onTyped,
  recipients,
  trailing,
  typed,
}: {
  readonly autoFocus?: boolean;
  readonly contacts: () => readonly Address[];
  readonly inputRef: Ref<HTMLInputElement>;
  readonly label: string;
  readonly onRecipients: (recipients: readonly string[]) => void;
  readonly onTyped: (text: string) => void;
  readonly recipients: readonly string[];
  readonly trailing?: ReactNode;
  readonly typed: string;
}) {
  const id = useId();

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const action = recipientKeyAction(event, typed, recipients, contacts());
    if (action.kind === "ignore") {
      return;
    }
    event.preventDefault();
    const input = event.currentTarget;
    if (action.kind === "reject") {
      input.setCustomValidity(unknownRecipient(typed));
      input.reportValidity();
      return;
    }
    onRecipients(action.recipients);
    onTyped("");
  };

  return (
    <div className="flex min-h-11 shrink-0 items-start gap-3 border-border border-b py-2.5">
      <label
        className="flex h-6 w-14 shrink-0 items-center text-[13px] text-ink-faint leading-4"
        htmlFor={id}
      >
        {label}
      </label>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
        {recipients.map((recipient) => (
          <RecipientChip
            key={recipient}
            onRemove={() =>
              onRecipients(recipients.filter((other) => other !== recipient))
            }
            recipient={recipient}
          />
        ))}
        <input
          autoComplete="off"
          autoFocus={autoFocus}
          className="h-6 min-w-32 flex-1 bg-transparent text-[13px] text-ink leading-4 outline-none placeholder:text-ink-faint"
          id={id}
          onChange={(event) => {
            event.currentTarget.setCustomValidity("");
            onTyped(event.currentTarget.value);
          }}
          onKeyDown={onKeyDown}
          placeholder={recipients.length === 0 ? "Name or email" : undefined}
          ref={inputRef}
          value={typed}
        />
      </div>
      {trailing}
    </div>
  );
}
