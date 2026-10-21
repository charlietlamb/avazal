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
    <div
      className="flex min-h-10 shrink-0 items-center gap-2 border-border-subtle border-b-[0.5px] pr-2 pl-3.5"
      data-design="compose-field"
    >
      <label
        className="flex h-7 w-13 shrink-0 items-center text-ink-faint text-xs leading-4"
        htmlFor={id}
      >
        {label}
      </label>
      <div className="relative flex min-w-0 flex-1 flex-wrap items-center gap-1.5 py-1">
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
          className="h-6 min-w-32 flex-1 bg-transparent text-ink-body text-xs leading-4 caret-caret outline-none placeholder:text-ink-subtle"
          id={id}
          onBlur={input.onBlur}
          onChange={(event) => {
            event.currentTarget.setCustomValidity("");
            onTyped(event.currentTarget.value);
          }}
          onFocus={input.onFocus}
          onKeyDown={input.onKeyDown}
          placeholder={recipients.length === 0 ? "Add recipient" : undefined}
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
