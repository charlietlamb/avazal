import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode, Ref } from "react";
import { useId } from "react";
import {
  ComposeField,
  MAIL_LABEL,
} from "@/components/mail/compose/compose-field";
import { RecipientChip } from "@/components/mail/compose/recipients/recipient-chip";
import {
  RecipientSuggestions,
  suggestionId,
} from "@/components/mail/compose/recipients/recipient-suggestions";
import { useRecipientInput } from "@/mail/compose/use-recipient-input";

const BAD_ADDRESS =
  "field-sizing-content min-w-0 flex-none rounded-item border-thin border-destructive/40 bg-destructive/10 px-2 font-medium text-destructive";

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
  const problemId = `${id}-problem`;
  const input = useRecipientInput({ onRecipients, onTyped, recipients, typed });
  return (
    <ComposeField className="gap-1.5">
      <label className={cn(MAIL_LABEL, "flex h-6 items-center")} htmlFor={id}>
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
          aria-describedby={input.problem === null ? undefined : problemId}
          aria-expanded={input.open}
          aria-invalid={input.problem !== null}
          autoComplete="off"
          autoFocus={autoFocus}
          className={cn(
            "h-6 min-w-32 flex-1 bg-transparent text-ink text-label leading-4.5 caret-caret outline-none placeholder:text-ink-subtle",
            input.problem !== null && BAD_ADDRESS
          )}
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
        {input.problem === null ? null : (
          <span
            className="text-destructive text-xs leading-4"
            id={problemId}
            role="alert"
          >
            {input.problem}
          </span>
        )}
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
            typed={typed}
          />
        ) : null}
      </div>
      {trailing}
    </ComposeField>
  );
}
