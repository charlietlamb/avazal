import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { useStore } from "@tanstack/react-form";
import { useDeletionForm } from "@/settings/deletion/use-deletion-form";

export function DeletionDialog({
  confirmation,
  description,
  fieldLabel,
  label,
  matches,
  onClose,
  onConfirm,
  pendingLabel,
  title,
}: {
  readonly confirmation: string;
  readonly description: string;
  readonly fieldLabel: string;
  readonly label: string;
  readonly matches: (confirmation: string) => boolean;
  readonly onClose: () => void;
  readonly onConfirm: (confirmation: string) => Promise<unknown>;
  readonly pendingLabel: string;
  readonly title: string;
}) {
  const { form, failure } = useDeletionForm({ matches, onClose, onConfirm });
  const pending = useStore(form.store, (state) => state.isSubmitting);
  const valid = useStore(form.store, (state) =>
    matches(state.values.confirmation)
  );
  const submit = () => {
    form.handleSubmit().catch(() => undefined);
  };
  return (
    <DialogFrame onClose={onClose} open pending={pending} width="confirm">
      <form
        className="contents"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <DialogFrame.Header>
          <DialogFrame.Heading>
            <DialogFrame.Title>{title}</DialogFrame.Title>
            <DialogFrame.Description>{description}</DialogFrame.Description>
          </DialogFrame.Heading>
        </DialogFrame.Header>
        <form.AppField name="confirmation">
          {(field) => (
            <field.TextField
              autoComplete="off"
              description={`Type ${confirmation} to confirm.`}
              label={fieldLabel}
              size="default"
            />
          )}
        </form.AppField>
        {failure === null ? null : (
          <DialogFrame.Failure
            reason={failure}
            title="Deletion wasn't completed"
          />
        )}
        <DialogFooter
          disabled={!valid}
          label={label}
          onCancel={onClose}
          onConfirm={submit}
          pending={pending}
          pendingLabel={pendingLabel}
          tone="destructive"
        />
      </form>
    </DialogFrame>
  );
}
