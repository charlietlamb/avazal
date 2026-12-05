import { useSuspenseQuery } from "@tanstack/react-query";
import { Button } from "@/ledger/components/controls/button";
import { WorkspaceIcon } from "@/ledger/components/workspace-icon/workspace-icon";
import { useUpdateWorkspace } from "@/ledger/features/settings/general/use-update-workspace";
import { Settings } from "@/ledger/features/settings/layout/settings";
import { useLedgerForm } from "@/ledger/hooks/form/use-ledger-form";
import { workspaceOptions } from "@/ledger/queries/settings-queries";

export function GeneralForm() {
  const { data: workspace } = useSuspenseQuery(workspaceOptions());
  const update = useUpdateWorkspace();
  const form = useLedgerForm({
    defaultValues: {
      name: workspace.name,
      joinByDomain: workspace.joinByDomain,
    },
    onSubmit: ({ value }) => update.mutateAsync(value),
  });
  const submitOnChange = { onChange: () => form.handleSubmit() };

  return (
    <Settings>
      <form
        className="contents"
        onSubmit={(event) => {
          event.preventDefault();
          form.handleSubmit();
        }}
      >
        <Settings.Section title="Workspace">
          <Settings.Row label="Name">
            <form.AppField
              listeners={{ onBlur: () => form.handleSubmit() }}
              name="name"
            >
              {(field) => <field.TextField aria-label="Workspace name" />}
            </form.AppField>
          </Settings.Row>
          <Settings.Row label="Icon">
            <WorkspaceIcon logo={workspace.logo} />
            <Button variant="outline">Replace</Button>
          </Settings.Row>
        </Settings.Section>
        <Settings.Section title="Joining">
          <Settings.Row
            label={`Anyone with an ${workspace.joinDomain} email can join`}
          >
            <form.AppField listeners={submitOnChange} name="joinByDomain">
              {(field) => <field.SwitchField aria-label="Join by domain" />}
            </form.AppField>
          </Settings.Row>
        </Settings.Section>
        <div className="flex flex-col pt-3">
          <Settings.Row label="Delete workspace">
            <Button variant="danger">Delete</Button>
          </Settings.Row>
        </div>
      </form>
    </Settings>
  );
}
