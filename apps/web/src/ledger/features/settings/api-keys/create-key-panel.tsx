import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogPanel } from "@avazal/ui/components/dialog-frame/dialog-panel";
import { toast } from "@avazal/ui/components/toast/show-toast";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { useStore } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CopyBox } from "@/ledger/features/settings/api-keys/copy-box";
import { createKeyFormOptions } from "@/ledger/features/settings/api-keys/create-key-form-options";
import { ScopeList } from "@/ledger/features/settings/api-keys/scope-list";
import {
  chosenScopes,
  EXPIRY_OPTIONS,
} from "@/ledger/features/settings/api-keys/scope-options";
import {
  createKeyMutation,
  keysOptions,
} from "@/ledger/queries/settings-queries";

export function CreateKeyPanel({ onClose }: { readonly onClose: () => void }) {
  const queryClient = useQueryClient();
  const createKey = useMutation({
    ...createKeyMutation(),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: keysOptions().queryKey }),
    onError: () =>
      toast.error({ id: "key-create", title: "Couldn’t create that key" }),
  });
  const form = useAppForm({
    ...createKeyFormOptions,
    onSubmit: ({ value }) =>
      createKey.mutate({
        name: value.name.trim(),
        scopes: chosenScopes(value.scopes),
        expiresInDays:
          value.expiry === "never" ? undefined : Number(value.expiry),
      }),
  });
  const ready = useStore(
    form.store,
    (state) =>
      state.values.name.trim() !== "" &&
      chosenScopes(state.values.scopes).length > 0
  );
  const submit = () => {
    if (ready && !createKey.isPending) {
      form.handleSubmit().catch(() => undefined);
    }
  };
  if (createKey.data) {
    return (
      <DialogPanel
        description="It won't be shown again."
        onClose={onClose}
        title="Key created"
        width="form"
      >
        <CopyBox className="w-full" label="key" value={createKey.data.secret} />
        <DialogFooter label="Done" onConfirm={onClose} />
      </DialogPanel>
    );
  }
  return (
    <DialogPanel
      onClose={onClose}
      pending={createKey.isPending}
      title="Create key"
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
            <field.TextField autoComplete="off" label="Name" size="default" />
          )}
        </form.AppField>
        <form.AppField name="expiry">
          {(field) => (
            <field.SelectField
              label="Expires"
              options={[...EXPIRY_OPTIONS]}
              size="default"
            />
          )}
        </form.AppField>
        <ScopeList form={form} />
        <DialogFooter
          disabled={!ready}
          label="Create key"
          onCancel={onClose}
          onConfirm={submit}
          pending={createKey.isPending}
          pendingLabel="Creating…"
        />
      </form>
    </DialogPanel>
  );
}
