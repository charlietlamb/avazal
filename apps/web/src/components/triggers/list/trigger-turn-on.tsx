import { TriggerRowButton } from "@/components/triggers/list/trigger-row-button";
import type { Trigger } from "@/triggers/trigger-model";
import { useToggleTrigger } from "@/triggers/triggers-queries";

export function TriggerTurnOn({ trigger }: { readonly trigger: Trigger }) {
  const toggle = useToggleTrigger();
  return (
    <TriggerRowButton
      label={`Turn on ${trigger.name}`}
      onClick={() => toggle(trigger.id, true)}
    >
      Turn on
    </TriggerRowButton>
  );
}
