import type { ComposeCreate, ComposeDraft } from "@avazal/schema/mail-ai";
import { AttachmentChips } from "@/components/mail/attachment-chips";
import { ComposeCopyToggles } from "@/components/mail/compose-copy-toggles";
import { ComposeField, FIELD_LABEL } from "@/components/mail/compose-field";
import { ComposeFooter } from "@/components/mail/compose-footer";
import {
  ComposeFromRow,
  type ComposeSender,
} from "@/components/mail/compose-from-row";
import { CARD } from "@/components/mail/draft-card";
import { DropOverlay } from "@/components/mail/drop-overlay";
import { ReaderBackRow } from "@/components/mail/reader-back-row";
import { ReaderFooter } from "@/components/mail/reader-footer";
import { ReaderFrame } from "@/components/mail/reader-frame";
import { RecipientRow } from "@/components/mail/recipient-row";
import { SendConfirmDialog } from "@/components/mail/send-confirm-dialog";
import type { RecipientRow as Row } from "@/mail/compose-send";
import { footerHints } from "@/mail/reader-hints";
import { showsFromPicker } from "@/mail/send-as";
import { hasRecipient, useComposeForm } from "@/mail/use-compose-form";

const ROW_LABELS: Record<Row, string> = { to: "To", cc: "Cc", bcc: "Bcc" };

const COMPOSE_HINTS = footerHints({ kind: "compose" });

export function ComposeForm({
  backLabel,
  draft,
  prefill = null,
  sender,
}: {
  readonly backLabel: string;
  readonly draft: ComposeDraft | null;
  readonly prefill?: ComposeCreate | null;
  readonly sender: ComposeSender | null;
}) {
  const compose = useComposeForm(draft, prefill);
  const { aliases, form, shown } = compose;
  const visible = (["to", "cc", "bcc"] as const).filter(
    (row) => row === "to" || shown[row]
  );
  return (
    <ReaderFrame
      footer={
        <ReaderFooter hints={COMPOSE_HINTS} onSchedule={compose.scheduleSend} />
      }
    >
      <ReaderBackRow label={backLabel} position={null} />
      <section
        aria-label="New email"
        className={CARD}
        data-design="composer"
        {...compose.attachments.dropzone}
      >
        {compose.attachments.dragging ? <DropOverlay /> : null}
        <form.Field name="from">
          {(field) => (
            <ComposeFromRow
              aliases={showsFromPicker(aliases) ? aliases : null}
              from={field.state.value}
              onFrom={field.handleChange}
              sender={sender}
            />
          )}
        </form.Field>
        {visible.map((row) => (
          <form.Field key={row} name={row}>
            {(recipients) => (
              <form.Field name={`typed.${row}`}>
                {(typed) => (
                  <RecipientRow
                    autoFocus={row === "to"}
                    inputRef={(input) => {
                      compose.inputs.current[row] = input ?? undefined;
                    }}
                    label={ROW_LABELS[row]}
                    onRecipients={recipients.handleChange}
                    onTyped={typed.handleChange}
                    recipients={recipients.state.value}
                    trailing={
                      row === "to" ? (
                        <ComposeCopyToggles
                          onToggle={compose.toggle}
                          shown={shown}
                        />
                      ) : null
                    }
                    typed={typed.state.value}
                  />
                )}
              </form.Field>
            )}
          </form.Field>
        ))}
        <form.Field name="subject">
          {(field) => (
            <ComposeField>
              <label className={FIELD_LABEL} htmlFor="compose-subject">
                Subject
              </label>
              <input
                className="min-w-0 flex-1 bg-transparent text-ink-body text-xs leading-4 caret-caret outline-none placeholder:text-ink-subtle"
                id="compose-subject"
                onChange={(event) => field.handleChange(event.target.value)}
                placeholder="Add a subject"
                value={field.state.value}
              />
            </ComposeField>
          )}
        </form.Field>
        <form.Field name="body">
          {(field) => (
            <textarea
              aria-label="Message"
              className="field-sizing-content min-h-40 w-full resize-none border-0 bg-transparent p-3.5 text-[14px] text-ink-body leading-[22px] caret-caret outline-none placeholder:text-ink-subtle"
              onChange={(event) => field.handleChange(event.target.value)}
              placeholder="Write a message"
              ref={compose.body}
              value={field.state.value}
            />
          )}
        </form.Field>
        <AttachmentChips
          chips={compose.attachments.chips}
          className="px-3.5 pb-3.5"
          onRemove={compose.attachments.dismiss}
        />
        <form.Subscribe selector={(state) => hasRecipient(state.values)}>
          {(ready) => (
            <ComposeFooter
              issues={compose.sendIssues}
              notice={compose.notice}
              onAttach={compose.attachments.add}
              onDiscard={compose.discard}
              onSchedule={compose.scheduleSend}
              onSend={compose.attemptSend}
              ready={ready}
              sending={compose.sending}
            />
          )}
        </form.Subscribe>
        <SendConfirmDialog {...compose.sendDialog} />
      </section>
    </ReaderFrame>
  );
}
