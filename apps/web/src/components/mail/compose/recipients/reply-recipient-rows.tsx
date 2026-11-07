import { RecipientRow } from "@/components/mail/compose/recipients/recipient-row";
import { RECIPIENT_LABELS } from "@/mail/compose/compose-send";
import {
  REPLY_ROWS,
  type ReplyRecipientsField,
} from "@/mail/compose/recipients/use-reply-recipients";

export function ReplyRecipientRows({
  recipients,
}: {
  readonly recipients: ReplyRecipientsField;
}) {
  const { form, inputs } = recipients;
  return REPLY_ROWS.map((row) => (
    <form.Field key={row} name={row}>
      {(list) => (
        <form.Field name={`typed.${row}`}>
          {(typed) => (
            <RecipientRow
              inputRef={(input) => {
                inputs.current[row] = input ?? undefined;
              }}
              label={RECIPIENT_LABELS[row]}
              onRecipients={list.handleChange}
              onTyped={typed.handleChange}
              recipients={list.state.value}
              typed={typed.state.value}
            />
          )}
        </form.Field>
      )}
    </form.Field>
  ));
}
