import { Button } from "@avazal/ui/components/button";
import { BaseDialog } from "@avazal/ui/components/dialog/base-dialog";
import { useForm } from "@tanstack/react-form";

const SAFE_LINK = /^(https?:\/\/|mailto:)/i;

export function EditorLinkDialog({
  onClose,
  onLink,
}: {
  readonly onClose: () => void;
  readonly onLink: (href: string) => void;
}) {
  const form = useForm({
    defaultValues: { href: "https://" },
    onSubmit: ({ value }) => {
      onLink(value.href);
      onClose();
    },
  });
  return (
    <BaseDialog onClose={onClose} open title="Add link">
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          form.handleSubmit();
        }}
      >
        <form.Field
          name="href"
          validators={{
            onChange: ({ value }) =>
              SAFE_LINK.test(value)
                ? undefined
                : "Use an https, http, or email link.",
          }}
        >
          {(field) => (
            <label className="grid gap-2 text-sm">
              Link address
              <input
                className="rounded-control border border-border bg-panel px-3 py-2"
                onChange={(event) => field.handleChange(event.target.value)}
                value={field.state.value}
              />
              {field.state.meta.errors.map((error) => (
                <span key={error} role="alert">
                  {error}
                </span>
              ))}
            </label>
          )}
        </form.Field>
        <Button size="sm" type="submit">
          Add link
        </Button>
      </form>
    </BaseDialog>
  );
}
