import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { DialogPanel } from "@avazal/ui/components/dialog-frame/dialog-panel";
import { FieldShell } from "@avazal/ui/components/form/field-shell";
import { Textarea } from "@avazal/ui/components/inputs/textarea";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import {
  PLAIN_SNIPPET,
  type Snippet,
} from "@/chat/composer/attachments/use-share-snippet";
import { CODE_LANGUAGES } from "@/chat/composer/editor/editor-commands";

const TYPES = CODE_LANGUAGES.map((language) => ({
  label: language.label,
  value: language.value ?? PLAIN_SNIPPET,
}));

const EMPTY: Snippet = {
  title: "",
  language: PLAIN_SNIPPET,
  content: "",
  message: "",
};

export function SnippetDialog({
  error,
  onClose,
  onShare,
  open,
  sharing,
}: {
  readonly error: string | null;
  readonly onClose: () => void;
  readonly onShare: (snippet: Snippet) => void;
  readonly open?: boolean;
  readonly sharing: boolean;
}) {
  const form = useAppForm({
    defaultValues: EMPTY,
    onSubmit: ({ value }) => {
      if (!sharing) {
        onShare(value);
      }
    },
  });
  return (
    <DialogPanel
      className="[&_[data-slot=select-trigger]]:h-8 [&_input]:h-8"
      onClose={onClose}
      open={open}
      pending={sharing}
      title="Create a snippet"
      width="picker"
    >
      <form
        className="grid gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          form.handleSubmit();
        }}
      >
        <div className="flex gap-3">
          <div className="min-w-0 flex-1">
            <form.AppField name="title">
              {(field) => (
                <field.TextField label="Title" placeholder="invoice-diff.ts" />
              )}
            </form.AppField>
          </div>
          <div className="w-40 shrink-0">
            <form.AppField name="language">
              {(field) => <field.SelectField label="Type" options={TYPES} />}
            </form.AppField>
          </div>
        </div>
        <form.Field
          name="content"
          validators={{
            onSubmit: ({ value }) =>
              value.trim() === "" ? "Add some content to share." : undefined,
          }}
        >
          {(field) => (
            <FieldShell field={field} label="Content">
              {(control) => (
                <Textarea
                  {...control}
                  className="field-sizing-content max-h-80 min-h-37.5 font-mono text-label"
                  id={field.name}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  onKeyDown={(event) => {
                    if (
                      event.key === "Enter" &&
                      (event.metaKey || event.ctrlKey)
                    ) {
                      event.preventDefault();
                      event.currentTarget.form?.requestSubmit();
                    }
                  }}
                  spellCheck={false}
                  value={field.state.value}
                />
              )}
            </FieldShell>
          )}
        </form.Field>
        <form.AppField name="message">
          {(field) => (
            <field.TextField
              label="Message (optional)"
              placeholder="Add a message"
            />
          )}
        </form.AppField>
        {error === null ? null : (
          <DialogFrame.Failure
            reason={error}
            title="Couldn't share the snippet"
          />
        )}
        <DialogFooter
          label="Share snippet"
          onCancel={onClose}
          onConfirm={() => {
            form.handleSubmit().catch(() => undefined);
          }}
          pending={sharing}
          pendingLabel="Sharing…"
        />
      </form>
    </DialogPanel>
  );
}
