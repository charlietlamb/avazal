import { useSuspenseQuery } from "@tanstack/react-query";
import { useAccount } from "@/ledger/api/account-context";
import { Button } from "@/ledger/components/controls/button";
import { WorkspaceIcon } from "@/ledger/components/workspace-icon/workspace-icon";
import { joinLabel } from "@/ledger/features/settings/general/join-label";
import { useWorkspaceSaves } from "@/ledger/features/settings/general/use-workspace-saves";
import { Settings } from "@/ledger/features/settings/layout/settings";
import {
  autosaveText,
  QUIETLY,
} from "@/ledger/features/settings/save/autosave-listeners";
import { useLedgerForm } from "@/ledger/hooks/form/use-ledger-form";
import { workspaceOptions } from "@/ledger/queries/settings-queries";

export function GeneralForm() {
  const account = useAccount();
  const { data: workspace } = useSuspenseQuery(workspaceOptions(account));
  const saves = useWorkspaceSaves({
    name: (name) => form.setFieldValue("name", name, QUIETLY),
    joinByDomain: (enabled) =>
      form.setFieldValue("joinByDomain", enabled, QUIETLY),
  });
  const form = useLedgerForm({
    defaultValues: {
      name: workspace.name,
      joinByDomain: workspace.join.enabled,
    },
  });
  const { canManage, domain } = workspace.join;

  return (
    <Settings>
      <form className="contents" onSubmit={(event) => event.preventDefault()}>
        <Settings.Section title="Workspace">
          <Settings.Row label="Name">
            <form.AppField
              listeners={autosaveText(workspace.name, saves.rename.mutate)}
              name="name"
            >
              {(field) => (
                <field.TextField
                  aria-label="Workspace name"
                  disabled={!canManage}
                />
              )}
            </form.AppField>
          </Settings.Row>
          <Settings.Row label="Icon">
            <WorkspaceIcon logo={workspace.logo} />
            <Button variant="outline">Replace</Button>
          </Settings.Row>
        </Settings.Section>
        <Settings.Section title="Joining">
          <Settings.Row label={joinLabel(workspace.join)}>
            <form.AppField
              listeners={{
                onChange: ({ value }) => saves.joinByDomain.mutate(value),
              }}
              name="joinByDomain"
            >
              {(field) => (
                <field.SwitchField
                  aria-label="Join by domain"
                  disabled={!canManage || domain === null}
                />
              )}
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
