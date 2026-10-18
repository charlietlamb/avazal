import type { Draft } from "@avazal/schema/mail";
import { ComposeCopyToggles } from "@/components/mail/compose-copy-toggles";
import { ComposeFooter } from "@/components/mail/compose-footer";
import { ComposeHeader } from "@/components/mail/compose-header";
import { RecipientRow } from "@/components/mail/recipient-row";
import { useComposeEditor } from "@/mail/compose-editor";

export function ComposeForm({ draft }: { readonly draft: Draft }) {
  const { fields, body, known, shown, toggle } = useComposeEditor(draft);
  return (
    <>
      <ComposeHeader />
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pt-3 pr-[120px] pl-10">
        <fields.Field name="to">
          {(field) => (
            <RecipientRow
              autoFocus
              known={known}
              label="To"
              onChange={field.handleChange}
              recipients={field.state.value}
              trailing={<ComposeCopyToggles onToggle={toggle} shown={shown} />}
            />
          )}
        </fields.Field>
        {shown.cc ? (
          <fields.Field name="cc">
            {(field) => (
              <RecipientRow
                known={known}
                label="Cc"
                onChange={field.handleChange}
                recipients={field.state.value}
              />
            )}
          </fields.Field>
        ) : null}
        {shown.bcc ? (
          <fields.Field name="bcc">
            {(field) => (
              <RecipientRow
                known={known}
                label="Bcc"
                onChange={field.handleChange}
                recipients={field.state.value}
              />
            )}
          </fields.Field>
        ) : null}
        <fields.Field name="subject">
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
        </fields.Field>
        <body.form.Field name="body">
          {(field) => (
            <textarea
              aria-label="Message"
              className="field-sizing-content min-h-40 w-full flex-1 resize-none border-0 bg-transparent pt-5 pb-6 text-[14px] text-ink leading-[22px] caret-caret outline-none placeholder:text-ink-faint"
              onChange={(event) => field.handleChange(event.target.value)}
              placeholder="Write your message"
              ref={body.textarea}
              value={field.state.value}
            />
          )}
        </body.form.Field>
      </div>
      <fields.Subscribe selector={(state) => state.values.to.length > 0}>
        {(canSend) => <ComposeFooter canSend={canSend} />}
      </fields.Subscribe>
    </>
  );
}
