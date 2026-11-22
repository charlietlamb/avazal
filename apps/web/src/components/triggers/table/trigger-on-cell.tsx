import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import { Switch } from "@avazal/ui/components/inputs/switch";
import { useToggleTrigger } from "@/triggers/triggers-queries";

export function TriggerOnCell({
  editable,
  trigger,
}: {
  readonly editable: boolean;
  readonly trigger: Trigger;
}) {
  const toggle = useToggleTrigger();
  return (
    <Switch
      aria-label={`${trigger.name} on`}
      checked={trigger.enabled}
      disabled={!editable}
      onCheckedChange={(enabled) => toggle(trigger.id, enabled)}
    />
  );
}
