import type { Contact } from "@avazal/schema/mail";
import { type KeyboardEvent, type ReactNode, useId } from "react";
import { RecipientChip } from "@/components/mail/recipient-chip";
import { resolveRecipient, withRecipient } from "@/mail/compose-recipients";

const UNKNOWN_RECIPIENT =
  "Type an email address, or the name of someone you've emailed";

export function RecipientRow({
  label,
  recipients,
  known,
  onChange,
  trailing,
  autoFocus = false,
}: {
  readonly autoFocus?: boolean;
  readonly label: string;
  readonly recipients: readonly Contact[];
  readonly known: readonly Contact[];
  readonly onChange: (recipients: readonly Contact[]) => void;
  readonly trailing?: ReactNode;
}) {
  const id = useId();

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    if (event.key === "Backspace" && input.value === "") {
      onChange(recipients.slice(0, -1));
      return;
    }
    if (event.key !== "Enter") {
      return;
    }
    event.preventDefault();
    const contact = resolveRecipient(input.value, known);
    if (!contact) {
      input.setCustomValidity(UNKNOWN_RECIPIENT);
      input.reportValidity();
      return;
    }
    onChange(withRecipient(recipients, contact));
    input.value = "";
  };

  return (
    <div className="flex min-h-11 shrink-0 items-center gap-3 border-border border-b py-2.5">
      <label
        className="w-14 shrink-0 text-[13px] text-ink-faint leading-4"
        htmlFor={id}
      >
        {label}
      </label>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
        {recipients.map((contact) => (
          <RecipientChip
            contact={contact}
            key={contact.email}
            onRemove={() =>
              onChange(recipients.filter((recipient) => recipient !== contact))
            }
          />
        ))}
        <input
          autoComplete="off"
          autoFocus={autoFocus}
          className="h-6 min-w-32 flex-1 bg-transparent text-[13px] text-ink leading-4 outline-none placeholder:text-ink-faint"
          id={id}
          onInput={(event) => event.currentTarget.setCustomValidity("")}
          onKeyDown={onKeyDown}
          placeholder={recipients.length === 0 ? "Name or email" : undefined}
        />
      </div>
      {trailing}
    </div>
  );
}
