import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { RunHistory } from "@/ledger/features/triggers/run-history";
import { TriggerActions } from "@/ledger/features/triggers/trigger-actions";
import { TriggerEditor } from "@/ledger/features/triggers/trigger-editor";
import { TriggerPageShell } from "@/ledger/features/triggers/trigger-page-shell";
import { TriggerProperties } from "@/ledger/features/triggers/trigger-properties";
import { triggerOptions } from "@/ledger/queries/trigger-queries";

const route = getRouteApi("/_dashboard/triggers/$triggerId");

export function TriggerPage() {
  const { triggerId } = route.useParams();
  const { data: trigger } = useSuspenseQuery(triggerOptions(triggerId));
  return (
    <TriggerPageShell
      actions={<TriggerActions triggerId={trigger.id} />}
      sidebar={<TriggerProperties trigger={trigger} />}
      title={trigger.name}
    >
      <TriggerEditor key={trigger.id} trigger={trigger} />
      <RunHistory triggerId={trigger.id} />
    </TriggerPageShell>
  );
}
