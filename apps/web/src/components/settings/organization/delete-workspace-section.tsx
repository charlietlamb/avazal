import { Button } from "@avazal/ui/components/buttons/button";
import { List } from "@avazal/ui/components/list/list";
import { useState } from "react";
import { DeletionDialog } from "@/components/settings/deletion/deletion-dialog";
import { SettingsCard } from "@/components/settings/layout/settings-card";
import { SettingsLane } from "@/components/settings/layout/settings-lane";
import { wipeDeviceCache } from "@/data/device-cache/open-device-cache";
import { forgetUser } from "@/data/device-cache/remembered-user";
import { removeWorkspace } from "@/settings/api/deletion-api";
import { workspaceMatches } from "@/settings/deletion/deletion-copy";

export function DeleteWorkspaceSection({ name }: { readonly name: string }) {
  const [open, setOpen] = useState(false);
  const remove = async (confirmation: string) => {
    await removeWorkspace(confirmation);
    forgetUser();
    await wipeDeviceCache();
    window.location.assign("/");
  };
  return (
    <>
      <SettingsCard title="Delete workspace">
        <List.Row>
          <List.Content>
            <List.Title>Delete this workspace</List.Title>
            <List.Description>
              Cancel billing and permanently remove access to this workspace for
              everyone. This can't be undone.
            </List.Description>
          </List.Content>
          <SettingsLane kind="action">
            <Button onClick={() => setOpen(true)} size="mail" variant="danger">
              Delete workspace
            </Button>
          </SettingsLane>
        </List.Row>
      </SettingsCard>
      {open ? (
        <DeletionDialog
          confirmation={name}
          description="Billing will be cancelled, all members will lose access and workspace encryption keys will be destroyed immediately. Remaining stored data and files will be purged after 30 days. This can't be undone."
          fieldLabel="Workspace name"
          label="Delete workspace"
          matches={(value) => workspaceMatches(name, value)}
          onClose={() => setOpen(false)}
          onConfirm={remove}
          pendingLabel="Deleting…"
          title="Delete this workspace?"
        />
      ) : null}
    </>
  );
}
