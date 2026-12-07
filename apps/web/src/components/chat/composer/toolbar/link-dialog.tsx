import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogPanel } from "@avazal/ui/components/dialog-frame/dialog-panel";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { linkTarget } from "@/chat/composer/rich-text/links";

export function LinkDialog({
  onClose,
  onSave,
  text,
}: {
  readonly onClose: () => void;
  readonly onSave: (text: string, url: string) => void;
  readonly text: string;
}) {
  const form = useAppForm({
    defaultValues: { linkText: text, linkUrl: "" },
    onSubmit: ({ value }) => {
      const url = linkTarget(value.linkUrl);
      if (url !== null) {
        onSave(value.linkText.trim(), url);
      }
    },
  });
  return (
    <DialogPanel
      className="[&_input]:h-8"
      initialFocus={() =>
        document.getElementById(text === "" ? "linkText" : "linkUrl")
      }
      onClose={onClose}
      title="Add link"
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
        <form.AppField name="linkText">
          {(field) => (
            <field.TextField label="Text" placeholder="Text to show" />
          )}
        </form.AppField>
        <form.AppField
          name="linkUrl"
          validators={{
            onSubmit: ({ value }) =>
              linkTarget(value) === null
                ? "Enter a link like useautumn.com."
                : undefined,
          }}
        >
          {(field) => (
            <field.TextField
              autoComplete="off"
              label="Link"
              placeholder="https://"
            />
          )}
        </form.AppField>
        <button aria-label="Save link" className="hidden" type="submit" />
        <DialogFooter
          label="Save"
          onCancel={onClose}
          onConfirm={() => {
            form.handleSubmit().catch(() => undefined);
          }}
        />
      </form>
    </DialogPanel>
  );
}
