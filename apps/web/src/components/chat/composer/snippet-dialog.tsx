import { Button } from "@avazal/ui/components/button";
import { BaseDialog } from "@avazal/ui/components/dialog/base-dialog";
import { FieldShell } from "@avazal/ui/components/form/field-shell";
import { Textarea } from "@avazal/ui/components/textarea";
import { useAppForm } from "@avazal/ui/hooks/use-app-form";
import { useMetaKeyLabel } from "@avazal/ui/hooks/use-meta-key-label";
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
  const mod = useMetaKeyLabel();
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
      className="sm:max-w-120"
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
        <div className="flex gap-2">
          <div className="min-w-0 flex-1">
            <form.AppField name="title">
              {(field) => (
                <field.TextField label="Title" placeholder="invoice-diff.ts" />
              )}
            </form.AppField>
          </div>
          <div className="w-35 shrink-0">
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
                  className="h-30 font-mono text-xs leading-5"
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
          <Button onClick={onClose} size="mail" type="button" variant="line">
            Cancel
          </Button>
          <Button disabled={sharing} size="mail" type="submit" variant="brand">
            {sharing ? "Sharing…" : "Share snippet"}
            <kbd
              aria-hidden
              className="font-medium font-sans text-2xs text-brand-key-foreground leading-4"
            >
              {mod === "⌘" ? "⌘↵" : "Ctrl ↵"}
            </kbd>
          </Button>
        </div>
      </form>
    </BaseDialog>
  );
}
