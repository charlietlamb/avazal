import { Button } from "@avazal/ui/components/button";
import { BaseDialog } from "@avazal/ui/components/dialog/base-dialog";
import { FieldShell } from "@avazal/ui/components/form/field-shell";
import { KbdChord } from "@avazal/ui/components/kbd";
import { Textarea } from "@avazal/ui/components/textarea";
import { useAppForm } from "@avazal/ui/hooks/use-app-form";
import { CODE_LANGUAGES } from "@/chat/composer/editor-commands";
import { PLAIN_SNIPPET, type Snippet } from "@/chat/composer/use-share-snippet";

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
  readonly open: boolean;
  readonly sharing: boolean;
}) {
  const form = useAppForm({
    defaultValues: EMPTY,
    validators: {
      onSubmit: ({ value }) =>
        value.content.trim() === "" ? "Add some content to share." : undefined,
    },
    onSubmit: ({ value }) => onShare(value),
  });
  return (
    <BaseDialog
      className="sm:max-w-130"
      onClose={onClose}
      open={open}
      title="Create a snippet"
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
        <form.Field name="content">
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
        <form.Subscribe selector={(state) => state.errors}>
          {(errors) => {
            const shown = errors.at(0) ?? error;
            return shown ? (
              <p className="text-destructive text-xs" role="alert">
                {String(shown)}
              </p>
            ) : null;
          }}
        </form.Subscribe>
        <div className="flex justify-end gap-2">
          <Button onClick={onClose} size="mail" type="button" variant="quiet">
            Cancel
          </Button>
          <Button disabled={sharing} size="mail" type="submit" variant="brand">
            {sharing ? "Sharing…" : "Share snippet"}
            <KbdChord aria-hidden keys="mod+enter" variant="brand-tile" />
          </Button>
        </div>
      </form>
    </BaseDialog>
  );
}
