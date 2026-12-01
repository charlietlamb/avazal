import type { InboxMailbox } from "@avazal/schema/mail/api/inbox";
import type { ComposeCreate, ComposeDraft } from "@avazal/schema/mail/ai";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { cn } from "@avazal/ui/lib/utils";
import { PencilSimpleIcon, TrashIcon } from "@phosphor-icons/react";
import { COMPOSER_CARD } from "@/components/chat/composer/frame/composer-card-class";
import { HomeHeader } from "@/components/chat/home/home-header";
import { AttachmentChips } from "@/components/mail/attachments/attachment-chips";
import { ComposeBody } from "@/components/mail/compose/compose-body";
import { ComposeCopyToggles } from "@/components/mail/compose/compose-copy-toggles";
import {
  ComposeFromRow,
  type ComposeSender,
} from "@/components/mail/compose/compose-from-row";
import { ComposeSubject } from "@/components/mail/compose/compose-subject";
import { ComposeSubjectAsk } from "@/components/mail/compose/compose-subject-ask";
import { DropOverlay } from "@/components/mail/compose/drop-overlay";
import { MailToolbar } from "@/components/mail/compose/mail-toolbar";
import { RecipientRow } from "@/components/mail/compose/recipients/recipient-row";
import { RECIPIENT_LABELS, RECIPIENT_ROWS } from "@/mail/compose/compose-send";
import { showsFromPicker } from "@/mail/compose/recipients/send-as";
import { isSendable, useComposeForm } from "@/mail/compose/use-compose-form";

export function ComposeForm({
  draft,
  mailboxes,
  prefill = null,
  sender,
}: {
  readonly draft: ComposeDraft | null;
  readonly mailboxes: readonly InboxMailbox[];
  readonly prefill?: ComposeCreate | null;
  readonly sender: ComposeSender | null;
}) {
  const compose = useComposeForm(draft, prefill);
  const { aliases, form, shown } = compose;
  const visible = RECIPIENT_ROWS.filter((row) => row === "to" || shown[row]);
  return (
    <>
      <HomeHeader icon={PencilSimpleIcon} title="New email">
        <IconButton
          aria-label="Discard draft"
          disabled={compose.sending}
          look="header"
          onClick={compose.discard}
        >
          <TrashIcon />
        </IconButton>
      </HomeHeader>
      <div className="flex min-h-0 flex-1 flex-col p-4">
        <section
          aria-label="New email"
          className={cn(COMPOSER_CARD, "relative min-h-0 flex-1")}
          data-design="composer"
          {...compose.attachments.dropzone}
        >
          {compose.attachments.dragging ? <DropOverlay /> : null}
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto [scrollbar-gutter:stable]">
            <form.Field name="from">
              {(field) => (
                <ComposeFromRow
                  accountId={compose.accountId}
                  aliases={showsFromPicker(aliases) ? aliases : null}
                  from={field.state.value}
                  mailboxes={mailboxes}
                  onFrom={field.handleChange}
                  onMailbox={compose.switchMailbox}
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
                        label={RECIPIENT_LABELS[row]}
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
                <ComposeSubject
                  inputRef={compose.subject}
                  onChange={field.handleChange}
                  value={field.state.value}
                />
              )}
            </form.Field>
            <form.Field name="body">
              {(field) => (
                <ComposeBody
                  bodyRef={compose.body}
                  onChange={field.handleChange}
                  value={field.state.value}
                />
              )}
            </form.Field>
            <AttachmentChips
              chips={compose.attachments.chips}
              className="px-3.5 pt-2 pb-2"
              onRemove={compose.attachments.dismiss}
            />
          </div>
          <form.Subscribe selector={(state) => isSendable(state.values)}>
            {(ready) => (
              <MailToolbar
                blocked={!ready}
                notice={compose.notice}
                onAttach={compose.attachments.add}
                onSchedule={compose.scheduleSend}
                onSend={compose.attemptSend}
                sending={compose.sending}
              />
            )}
          </form.Subscribe>
          {compose.subjectAsk ? (
            <ComposeSubjectAsk
              onAdd={compose.addSubject}
              onDismiss={compose.dismissSubjectAsk}
              onSend={compose.sendWithoutSubject}
            />
          ) : null}
        </section>
      </div>
    </>
  );
}
