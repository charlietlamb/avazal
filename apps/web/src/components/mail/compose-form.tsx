import type { ComposeCreate, ComposeDraft } from "@avazal/schema/mail-ai";
import { cn } from "@avazal/ui/lib/utils";
import { AttachmentChips } from "@/components/mail/attachment-chips";
import { ComposeCopyToggles } from "@/components/mail/compose-copy-toggles";
import { ComposeFooter } from "@/components/mail/compose-footer";
import { ComposeFromRow } from "@/components/mail/compose-from-row";
import { ComposeHeader } from "@/components/mail/compose-header";
import { DropOverlay } from "@/components/mail/drop-overlay";
import { RecipientRow } from "@/components/mail/recipient-row";
import { SendConfirmDialog } from "@/components/mail/send-confirm-dialog";
import type { RecipientRow as Row } from "@/mail/compose-send";
import { showsFromPicker } from "@/mail/send-as";
import { useComposeForm } from "@/mail/use-compose-form";

const ROW_LABELS: Record<Row, string> = { to: "To", cc: "Cc", bcc: "Bcc" };

export function ComposeForm({
  draft,
  prefill = null,
}: {
  readonly draft: ComposeDraft | null;
  readonly prefill?: ComposeCreate | null;
}) {
  const compose = useComposeForm(draft, prefill);
  const { aliases, form, shown } = compose;
  const visible = (["to", "cc", "bcc"] as const).filter(
    (row) => row === "to" || shown[row]
  );
  return (
    <div
      className="relative flex min-h-0 flex-1 flex-col"
      {...compose.attachments.dropzone}
    >
      {compose.attachments.dragging ? <DropOverlay /> : null}
      <ComposeHeader />
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pt-3 pr-[120px] pl-10">
        {showsFromPicker(aliases) ? (
          <form.Field name="from">
            {(field) => (
              <ComposeFromRow
                aliases={aliases}
                from={field.state.value}
                onFrom={field.handleChange}
              />
            )}
          </form.Field>
        ) : null}
        {visible.map((row) => (
          <form.Field key={row} name={row}>
            {(recipients) => (
              <form.Field name={`typed.${row}`}>
                {(typed) => (
                  <RecipientRow
                    autoFocus={row === "to"}
                    contacts={compose.contacts}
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
            <label className="flex h-11 shrink-0 items-center gap-3 border-border border-b">
              <span className="w-14 shrink-0 text-[13px] text-ink-faint leading-4">
                Subject
              </span>
              <input
                className="min-w-0 flex-1 bg-transparent text-[13px] text-ink leading-4 outline-none placeholder:text-ink-faint"
                onChange={(event) => field.handleChange(event.target.value)}
                placeholder="What's this about?"
                value={field.state.value}
              />
            </label>
          )}
        </form.Field>
        <form.Field name="body">
          {(field) => (
            <textarea
              aria-label="Message"
              className={cn(
                "field-sizing-content min-h-40 w-full resize-none border-0 bg-transparent pt-5 pb-6 text-[14px] text-ink leading-[22px] caret-caret outline-none placeholder:text-ink-faint",
                compose.attachments.chips.length === 0 && "flex-1"
              )}
              onChange={(event) => field.handleChange(event.target.value)}
              placeholder="Write your message"
              ref={compose.body}
              value={field.state.value}
            />
          )}
        </form.Field>
        <AttachmentChips
          chips={compose.attachments.chips}
          className="pb-6"
          onRemove={compose.attachments.dismiss}
        />
      </div>
      <ComposeFooter
        notice={compose.notice}
        onAttach={compose.attachments.add}
        onDiscard={compose.discard}
        onSchedule={compose.scheduleSend}
        onSend={compose.attemptSend}
        sending={compose.sending}
        warnings={compose.sendWarnings}
      />
      <SendConfirmDialog {...compose.sendDialog} />
    </div>
  );
}
