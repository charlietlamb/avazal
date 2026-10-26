import { RecipientRow } from "@/components/mail/recipient-row";
import {
  REPLY_ROWS,
  type ReplyRecipientsField,
  type ReplyRow,
} from "@/mail/use-reply-recipients";

const ROW_LABELS: Record<ReplyRow, string> = { to: "To", cc: "Cc" };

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
              label={ROW_LABELS[row]}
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
