import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { DialogPanel } from "@avazal/ui/components/dialog-frame/dialog-panel";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { useStore } from "@tanstack/react-form";
import { useWorkspaceActions } from "@/ledger/components/shell/use-workspace-actions";

const NAME_LIMIT = 64;

export function CreateWorkspaceDialog({
  onClose,
}: {
  readonly onClose: () => void;
}) {
  const { create } = useWorkspaceActions();
  const form = useAppForm({
    defaultValues: { name: "" },
    onSubmit: ({ value }) =>
      create.mutateAsync(value.name.trim()).then(onClose, () => undefined),
  });
  const named = useStore(
    form.store,
    (state) => state.values.name.trim() !== ""
  );
  const submit = () => {
    if (named && !create.isPending) {
      form.handleSubmit().catch(() => undefined);
    }
  };
  return (
    <DialogPanel
      onClose={onClose}
      pending={create.isPending}
      title="Create workspace"
      width="form"
    >
      <form
        className="contents"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <form.AppField name="name">
          {(field) => (
            <field.TextField
              autoComplete="off"
              label="Name"
              maxLength={NAME_LIMIT}
              onValueChange={() => create.reset()}
              placeholder="Acme"
              size="default"
            />
          )}
        </form.AppField>
        {create.isError ? (
          <DialogFrame.Failure
            reason={create.error.message}
            title="Couldn't create the workspace"
          />
        ) : null}
        <DialogFooter
          disabled={!named}
          label="Create workspace"
          onCancel={onClose}
          onConfirm={submit}
          pending={create.isPending}
          pendingLabel="Creating…"
        />
      </form>
    </DialogPanel>
  );
}
