import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { RunHistory } from "@/features/triggers/run-history";
import { TriggerActions } from "@/features/triggers/trigger-actions";
import { TriggerEditor } from "@/features/triggers/trigger-editor";
import { TriggerPageShell } from "@/features/triggers/trigger-page-shell";
import { TriggerProperties } from "@/features/triggers/trigger-properties";
import { triggerOptions } from "@/queries/trigger-queries";

const route = getRouteApi("/_app/triggers/$triggerId");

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
