import { TRIGGER_PROMPT_MAX } from "@avazal/triggers/schema/trigger-text";
import { ComposerFrame } from "@avazal/ui/components/composer-frame/composer-frame";
import { Input } from "@avazal/ui/components/inputs/input";
import type { ledgerConditionField } from "@/triggers/ledger-condition";

export function TriggerConditionField({
  edited,
  field,
  onChange,
}: {
  readonly edited: string | undefined;
  readonly field: ReturnType<typeof ledgerConditionField>;
  readonly onChange: (value: string) => void;
}) {
  if (field.mode === "hidden") {
    return null;
  }
  const readOnly = field.mode === "readOnly";
  return (
    <ComposerFrame.Field label="Only if">
      <Input
        aria-label="Only if"
        className="w-full"
        maxLength={TRIGGER_PROMPT_MAX}
        onChange={(event) => onChange(event.currentTarget.value)}
        readOnly={readOnly}
        value={readOnly ? field.value : (edited ?? field.value)}
      />
    </ComposerFrame.Field>
  );
}
