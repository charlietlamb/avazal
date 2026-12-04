import { AuthButton } from "@/features/auth/auth-button";
import { AUTH_FIELD } from "@/features/auth/auth-field-class";
import { AuthScreen } from "@/features/auth/layout/auth-screen";
import { useCreateWorkspace } from "@/features/auth/workspaces/use-create-workspace";
import { useLedgerForm } from "@/hooks/form/use-ledger-form";

export function CreateWorkspacePage() {
  const { domain, create } = useCreateWorkspace();
  const form = useLedgerForm({
    defaultValues: { name: "", joinByDomain: true },
    onSubmit: ({ value }) => create(value),
  });

  return (
    <AuthScreen footer={<AuthScreen.SignedIn />}>
      <AuthScreen.Mark />
      <AuthScreen.Heading title="Create a workspace" />
      <form
        className="flex w-full flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          form.handleSubmit();
        }}
      >
        <form.AppField name="name">
          {(field) => (
            <field.TextField
              aria-label="Workspace name"
              autoFocus
              className={AUTH_FIELD}
              placeholder="Workspace name"
              required
            />
          )}
        </form.AppField>
        <div className="flex h-11 shrink-0 items-center gap-3">
          <label
            className="grow basis-0 font-medium text-ink text-label/4.5"
            htmlFor="joinByDomain"
          >
            {`Anyone with an ${domain} email can join`}
          </label>
          <form.AppField name="joinByDomain">
            {(field) => <field.SwitchField />}
          </form.AppField>
        </div>
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(isSubmitting) => (
            <AuthButton disabled={isSubmitting} type="submit" variant="primary">
              Create workspace
            </AuthButton>
          )}
        </form.Subscribe>
      </form>
    </AuthScreen>
  );
}
