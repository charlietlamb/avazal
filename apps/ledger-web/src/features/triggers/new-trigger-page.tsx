import { useSuspenseQuery } from "@tanstack/react-query";
import { OwnerRow } from "@/features/triggers/owner-row";
import { TriggerEditor } from "@/features/triggers/trigger-editor";
import { TriggerPageShell } from "@/features/triggers/trigger-page-shell";
import { sessionOptions } from "@/queries/settings-queries";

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
