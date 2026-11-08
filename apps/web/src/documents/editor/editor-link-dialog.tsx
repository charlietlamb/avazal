import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";

const SAFE_LINK = /^(https?:\/\/|mailto:)/i;

export function EditorLinkDialog({
  onClose,
  onLink,
}: {
  readonly onClose: () => void;
  readonly onLink: (href: string) => void;
}) {
  const form = useAppForm({
    defaultValues: { href: "https://" },
    onSubmit: ({ value }) => {
      onLink(value.href);
      onClose();
    },
  });
  const submit = () => {
    form.handleSubmit().catch(() => undefined);
  };
  return (
    <DialogFrame
      initialFocus={() => document.getElementById("href")}
      onClose={onClose}
      open
      width="form"
    >
      <DialogFrame.Header>
        <DialogFrame.Heading>
          <DialogFrame.Title>Add link</DialogFrame.Title>
        </DialogFrame.Heading>
        <DialogFrame.Close />
      </DialogFrame.Header>
      <form
        className="contents"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <form.AppField
          name="href"
          validators={{
            onChange: ({ value }) =>
              SAFE_LINK.test(value)
                ? undefined
                : "Use an https, http, or email link.",
          }}
        >
          {(field) => (
            <field.TextField
              autoComplete="off"
              label="Link address"
              size="default"
            />
          )}
        </form.AppField>
        <DialogFooter label="Add link" onCancel={onClose} onConfirm={submit} />
      </form>
    </DialogFrame>
  );
}
