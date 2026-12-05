import { cn } from "@avazal/ui/lib/utils";
import type { EventField } from "@/ledger/features/log/event-fields";
import { LogFieldValue } from "@/ledger/features/log/log-field-value";

export function LogField({
  field,
  labelClassName,
}: {
  readonly field: EventField;
  readonly labelClassName: string;
}) {
  return (
    <div className="flex h-7 shrink-0 items-center">
      <div
        className={cn("shrink-0 text-ink-faint text-label/4.5", labelClassName)}
      >
        {field.label}
      </div>
      <LogFieldValue field={field} />
    </div>
  );
}
