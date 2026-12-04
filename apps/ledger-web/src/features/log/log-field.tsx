import { cn } from "@avazal/ui/lib/utils";
import type { EventField } from "@/features/log/event-fields";
import { LogChip } from "@/features/log/log-chip";

function Mono({ children }: { readonly children: string }) {
  return <div className="font-mono text-ink text-xs/4">{children}</div>;
}

function FieldValue({ field }: { readonly field: EventField }) {
  const [first = "", second = ""] = field.values;
  if (field.style === "chip") {
    return <LogChip>{first}</LogChip>;
  }
  if (field.style === "mono") {
    return <Mono>{first}</Mono>;
  }
  if (field.style === "flow") {
    return (
      <>
        <Mono>{first}</Mono>
        <div className="px-1.5 text-ink-faint text-label/4.5">→</div>
        <Mono>{second}</Mono>
      </>
    );
  }
  return <div className="text-ink text-label/4.5">{first}</div>;
}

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
      <FieldValue field={field} />
    </div>
  );
}
