import { useRef } from "react";
import { Button } from "@/ledger/components/controls/button";
import { Dialog } from "@/ledger/components/dialog/dialog";
import { useWorkspaceActions } from "@/ledger/components/shell/use-workspace-actions";
import { DialogField } from "@/ledger/features/settings/layout/dialog-field";
import { useLedgerForm } from "@/ledger/hooks/form/use-ledger-form";

const NAME_LIMIT = 64;

export function CreateWorkspaceDialog({
  onOpenChange,
  open,
}: {
  readonly onOpenChange: (open: boolean) => void;
  readonly open: boolean;
}) {
  const nameRef = useRef<HTMLInputElement>(null);
  const { create } = useWorkspaceActions();
  const form = useLedgerForm({
    defaultValues: { name: "" },
    onSubmit: ({ value }) =>
      create.mutate(value.name.trim(), {
        onSuccess: () => onOpenChange(false),
      }),
  });

  return (
    <Dialog
      onOpenChange={onOpenChange}
      onOpenChangeComplete={(opened) => {
        if (!opened) {
          form.reset();
          create.reset();
        }
      }}
      open={open}
    >
      <Dialog.Popup className="w-120" initialFocus={nameRef}>
        <Dialog.Header>Create workspace</Dialog.Header>
        <form
          className="contents"
          onSubmit={(event) => {
            event.preventDefault();
            form.handleSubmit();
          }}
        >
          <div className="flex flex-col gap-2">
            <DialogField label="Name">
              <form.AppField name="name">
                {(field) => (
                  <field.TextField
                    aria-describedby="create-workspace-error"
                    aria-invalid={create.isError}
                    aria-label="Name"
                    className="w-auto grow basis-0"
                    maxLength={NAME_LIMIT}
                    onInput={() => create.reset()}
                    ref={nameRef}
                  />
                )}
              </form.AppField>
            </DialogField>
            {create.error ? (
              <p
                className="text-destructive text-label/4.5"
                id="create-workspace-error"
                role="alert"
              >
                {create.error.message}
              </p>
            ) : null}
          </div>
          <div className="flex items-center justify-end gap-2 pt-1">
            <Dialog.Close
              render={<Button className="text-ink-secondary" variant="ghost" />}
            >
              Cancel
            </Dialog.Close>
            <form.Subscribe
              selector={(state) => state.values.name.trim().length > 0}
            >
              {(named) => (
                <Button
                  disabled={!named || create.isPending}
                  type="submit"
                  variant="primary"
                >
                  Create workspace
                </Button>
              )}
            </form.Subscribe>
          </div>
        </form>
      </Dialog.Popup>
    </Dialog>
  );
}
