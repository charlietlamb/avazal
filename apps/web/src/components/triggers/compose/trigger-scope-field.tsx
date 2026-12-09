import type { TriggerScope } from "@avazal/schema/ambient/triggers/trigger";
import { Segmented } from "@/ledger/components/controls/segmented";
import { triggerScopeOptions } from "@/triggers/trigger-scope-options";
import { useTriggerMeta } from "@/triggers/use-trigger-meta";

export function TriggerScopeField({
  onChange,
  readOnly,
  scope,
}: {
  readonly onChange: (scope: TriggerScope) => void;
  readonly readOnly: boolean;
  readonly scope: TriggerScope;
}) {
  const { admin } = useTriggerMeta();
  return (
    <Segmented
      aria-label="Owner"
      className="*:flex-1"
      onValueChange={onChange}
      options={triggerScopeOptions({ admin, readOnly })}
      readOnly={readOnly}
      size="md"
      value={scope}
    />
  );
}
