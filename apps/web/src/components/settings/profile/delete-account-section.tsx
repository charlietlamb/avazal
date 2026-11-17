import { Button } from "@avazal/ui/components/buttons/button";
import { List } from "@avazal/ui/components/list/list";
import { useState } from "react";
import { DeletionDialog } from "@/components/settings/deletion/deletion-dialog";
import { SettingsCard } from "@/components/settings/layout/settings-card";
import { SettingsLane } from "@/components/settings/layout/settings-lane";
import { SettingsQueryState } from "@/components/settings/layout/settings-query-state";
import {
  deletionProblem,
  emailMatches,
  scheduledDeletionNotice,
} from "@/settings/deletion/deletion-copy";
import { useAccountDeletion } from "@/settings/deletion/use-account-deletion";

export function DeleteAccountSection({ email }: { readonly email: string }) {
  const [open, setOpen] = useState(false);
  const { status, cancel, schedule } = useAccountDeletion(email !== "");
  const scheduledAt = status.data?.scheduledAt ?? null;
  const card = (
    <SettingsCard title="Delete account">
      <List.Row>
        <List.Content>
          <List.Title>Account deletion</List.Title>
          <List.Description className="min-h-10">
            {scheduledDeletionNotice(scheduledAt)}
          </List.Description>
        </List.Content>
        <SettingsLane kind="action">
          {scheduledAt === null ? (
            <Button
              disabled={!email || status.data === undefined}
              onClick={() => setOpen(true)}
              size="mail"
              variant="danger"
            >
              Delete account
            </Button>
          ) : (
            <Button
              disabled={cancel.isPending}
              onClick={() => cancel.mutate()}
              size="mail"
              variant="line"
            >
              {cancel.isPending ? "Cancelling…" : "Cancel deletion"}
            </Button>
          )}
        </SettingsLane>
      </List.Row>
      {cancel.isError ? (
        <List.Footnote>
          <span role="alert">{deletionProblem(cancel.error)}</span>
        </List.Footnote>
      ) : null}
    </SettingsCard>
  );
  return (
    <>
      <SettingsQueryState
        noun="account deletion status"
        placeholder={card}
        query={status}
      >
        {() => card}
      </SettingsQueryState>
      {open ? (
        <DeletionDialog
          confirmation={email}
          description="Your account, sign-in sessions, connected accounts and personal data will be deleted after 7 days. Workspaces where you're the only member will also be deleted. You can cancel from this page before the scheduled date."
          fieldLabel="Confirm email"
          label="Schedule deletion"
          matches={(value) => emailMatches(email, value)}
          onClose={() => setOpen(false)}
          onConfirm={schedule}
          pendingLabel="Scheduling…"
          title="Delete your account?"
        />
      ) : null}
    </>
  );
}
