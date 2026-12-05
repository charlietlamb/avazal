import { useMutation, useQueryClient } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { useRef } from "react";
import { Button } from "@/ledger/components/controls/button";
import { Dialog } from "@/ledger/components/dialog/dialog";
import { AccessList } from "@/ledger/features/settings/api-keys/access-list";
import { EXPIRY_OPTIONS } from "@/ledger/features/settings/api-keys/access-options";
import { CopyBox } from "@/ledger/features/settings/api-keys/copy-box";
import { createKeyFormOptions } from "@/ledger/features/settings/api-keys/create-key-form-options";
import { DialogField } from "@/ledger/features/settings/layout/dialog-field";
import { useLedgerForm } from "@/ledger/hooks/form/use-ledger-form";
import {
  createKeyMutation,
  keysOptions,
} from "@/ledger/queries/settings-queries";

const routeApi = getRouteApi("/settings/api-keys");

export function CreateKeyDialog() {
  const { create } = routeApi.useSearch();
  const navigate = routeApi.useNavigate();
  const queryClient = useQueryClient();
  const nameRef = useRef<HTMLInputElement>(null);
  const createKey = useMutation({
    ...createKeyMutation(),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: keysOptions().queryKey }),
  });
  const form = useLedgerForm({
    ...createKeyFormOptions,
    onSubmit: ({ value }) =>
      createKey.mutateAsync({
        name: value.name,
        access: value.access,
        expiresInDays: value.expiry === "never" ? null : Number(value.expiry),
      }),
  });

  return (
    <Dialog
      onOpenChange={(open) =>
        navigate({
          search: (previous) => ({ ...previous, create: open || undefined }),
        })
      }
      onOpenChangeComplete={(open) => {
        if (!open) {
          form.reset();
          createKey.reset();
        }
      }}
      open={create === true}
    >
      <Dialog.Popup className="w-120" initialFocus={nameRef}>
        {createKey.data ? (
          <>
            <Dialog.Header>Key created</Dialog.Header>
            <CopyBox
              className="w-full"
              label="key"
              value={createKey.data.secret}
            />
            <div className="flex items-center justify-end pt-1">
              <Dialog.Close render={<Button variant="primary" />}>
                Done
              </Dialog.Close>
            </div>
          </>
        ) : (
          <>
            <Dialog.Header>Create key</Dialog.Header>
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
                        aria-label="Name"
                        className="w-auto grow basis-0"
                        ref={nameRef}
                      />
                    )}
                  </form.AppField>
                </DialogField>
                <DialogField label="Expires">
                  <form.AppField name="expiry">
                    {(field) => (
                      <field.SelectField
                        aria-label="Expires"
                        className="w-auto grow basis-0"
                        options={EXPIRY_OPTIONS}
                        variant="raised"
                      />
                    )}
                  </form.AppField>
                </DialogField>
              </div>
              <AccessList form={form} />
              <div className="flex items-center justify-end gap-2 pt-1">
                <Dialog.Close
                  render={
                    <Button className="text-ink-secondary" variant="ghost" />
                  }
                >
                  Cancel
                </Dialog.Close>
                <form.Subscribe selector={(state) => state.values.name}>
                  {(name) => (
                    <Button
                      disabled={name.trim().length === 0}
                      type="submit"
                      variant="primary"
                    >
                      Create key
                    </Button>
                  )}
                </form.Subscribe>
              </div>
            </form>
          </>
        )}
      </Dialog.Popup>
    </Dialog>
  );
}
