import type { TriggerScope } from "@avazal/schema/ambient/triggers/trigger";
import { Segmented } from "@/ledger/components/controls/segmented";
import { useTriggerMeta } from "@/triggers/use-trigger-meta";

export function TriggerScopeField({
  onChange,
  scope,
}: {
  readonly onChange: (scope: TriggerScope) => void;
  readonly scope: TriggerScope;
}) {
  const { admin } = useTriggerMeta();
  return (
    <Segmented
      aria-label="Owner"
      className="*:flex-1"
      onValueChange={onChange}
      options={[
        { label: "Personal", value: "personal" },
        {
          detail: admin ? undefined : "Admins only",
          disabled: !admin,
          label: "Organization",
          value: "team",
        },
      ]}
      size="md"
      value={scope}
    />
  );
}
