import type { WorkspaceConnection } from "@avazal/schema/chat/api/workspaces";
import { Button } from "@avazal/ui/components/buttons/button";
import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import { List } from "@avazal/ui/components/list/list";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { resetSidebarSections } from "@/chat/api/workspace-api";
import { sidebarQuery } from "@/chat/data/chat-queries";
import { SettingsLane } from "@/components/settings/layout/settings-lane";
import { INLINE_ERRORS } from "@/errors/error-policy";

export function ResetSidebarRow({
  connection,
}: {
  readonly connection: WorkspaceConnection;
}) {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  const workspaceId = connection.workspace.id;
  const reset = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: () => resetSidebarSections(workspaceId),
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: sidebarQuery(workspaceId).queryKey,
      }),
  });
  return (
    <List.Row>
      <List.Content>
        <List.Title>Sidebar sections</List.Title>
        <List.Description>
          {reset.isError
            ? "Turn on Full sync and try again once your Slack sidebar has synced."
            : "Your sections and stars came from Slack. Reset to match Slack again."}
        </List.Description>
      </List.Content>
      <SettingsLane kind="action">
        <Button onClick={() => setOpen(true)} size="mail" variant="line">
          Reset from Slack
        </Button>
      </SettingsLane>
      <ConfirmDialog
        confirmLabel="Reset"
        description="Your sections, stars and the conversations in them are replaced with your Slack sidebar as it last synced."
        onClose={() => setOpen(false)}
        onConfirm={async () => {
          await reset.mutateAsync().catch(() => undefined);
        }}
        open={open}
        title="Reset sidebar from Slack?"
        tone="destructive"
      />
    </List.Row>
  );
}
