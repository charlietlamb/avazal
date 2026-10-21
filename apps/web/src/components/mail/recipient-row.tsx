import type { ReactNode, Ref } from "react";
import { useId } from "react";
import { RecipientChip } from "@/components/mail/recipient-chip";
import {
  RecipientSuggestions,
  suggestionId,
} from "@/components/mail/recipient-suggestions";
import { useRecipientInput } from "@/mail/use-recipient-input";

export function RecipientRow({
  autoFocus = false,
  inputRef,
  label,
  onRecipients,
  onTyped,
  recipients,
  trailing,
  typed,
}: {
  readonly autoFocus?: boolean;
  readonly inputRef: Ref<HTMLInputElement>;
  readonly label: string;
  readonly onRecipients: (recipients: readonly string[]) => void;
  readonly onTyped: (text: string) => void;
  readonly recipients: readonly string[];
  readonly trailing?: ReactNode;
  readonly typed: string;
}) {
  const id = useId();
  const listId = `${id}-suggestions`;
  const input = useRecipientInput({ onRecipients, onTyped, recipients, typed });
  return (
    <div className="flex min-h-11 shrink-0 items-start gap-3 border-border border-b py-2.5">
      <label
        className="flex h-6 w-14 shrink-0 items-center text-[13px] text-ink-faint leading-4"
        htmlFor={id}
      >
        {label}
      </label>
      <div className="relative flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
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
          aria-activedescendant={
            input.open && input.active !== null
              ? suggestionId(listId, input.active)
              : undefined
          }
          aria-autocomplete="list"
          aria-controls={input.open ? listId : undefined}
          aria-expanded={input.open}
          autoComplete="off"
          autoFocus={autoFocus}
          className="h-6 min-w-32 flex-1 bg-transparent text-[13px] text-ink leading-4 outline-none placeholder:text-ink-faint"
          id={id}
          onBlur={input.onBlur}
          onChange={(event) => {
            event.currentTarget.setCustomValidity("");
            onTyped(event.currentTarget.value);
          }}
          onFocus={input.onFocus}
          onKeyDown={input.onKeyDown}
          placeholder={recipients.length === 0 ? "Name or email" : undefined}
          ref={inputRef}
          role="combobox"
          value={typed}
        />
        {input.open ? (
          <RecipientSuggestions
            active={input.active}
            id={listId}
            onChoose={(index) => {
              const field = document.getElementById(id);
              if (field instanceof HTMLInputElement) {
                field.setCustomValidity("");
              }
              input.choose(index);
            }}
            suggestions={input.suggestions}
          />
        ) : null}
      </div>
      {trailing}
    </div>
  );
}
