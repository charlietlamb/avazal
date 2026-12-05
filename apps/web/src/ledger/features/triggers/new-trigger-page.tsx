import { useSuspenseQuery } from "@tanstack/react-query";
import { OwnerRow } from "@/ledger/features/triggers/owner-row";
import { TriggerEditor } from "@/ledger/features/triggers/trigger-editor";
import { TriggerPageShell } from "@/ledger/features/triggers/trigger-page-shell";
import { sessionOptions } from "@/ledger/queries/settings-queries";

export function NewTriggerPage() {
  const { data: session } = useSuspenseQuery(sessionOptions());
  return (
    <TriggerPageShell
      sidebar={<OwnerRow owner={session.person} />}
      title="New trigger"
    >
      <TriggerEditor />
    </TriggerPageShell>
  );
}
