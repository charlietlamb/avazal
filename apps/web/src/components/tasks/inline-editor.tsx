import type { FieldValue } from "@avazal/schema/tasks";
import { cn } from "@avazal/ui/lib/utils";
import { useState } from "react";
import {
  type InputKind,
  parseValueInput,
  sameValue,
  valueInput,
} from "@/tasks/value-input";

export function InlineEditor({
  kind,
  onCancel,
  onSave,
  placeholder,
  value,
  year,
}: {
  readonly kind: InputKind;
  readonly onCancel: () => void;
  readonly onSave: (value: FieldValue) => void;
  readonly placeholder?: string;
  readonly value: FieldValue | undefined;
  readonly year: number;
}) {
  const [invalid, setInvalid] = useState(false);
  const commit = (raw: string) => {
    const next = parseValueInput(kind, raw, year);
    if (next === null) {
      setInvalid(true);
      return;
    }
    if (sameValue(value, next)) {
      onCancel();
      return;
    }
    onSave(next);
  };
  return (
    <span className="flex h-full w-full p-1">
      <input
        aria-invalid={invalid}
        autoFocus
        className={cn(
          "inset-ring inset-ring-ink-faint w-full min-w-0 rounded-item bg-raised px-2 text-ink text-label leading-4.5 shadow-popup outline-none",
          invalid && "inset-ring-destructive/60"
        )}
        defaultValue={valueInput(value)}
        inputMode={kind === "Number" ? "decimal" : undefined}
        onBlur={onCancel}
        onChange={() => setInvalid(false)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commit(event.currentTarget.value);
          }
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            onCancel();
          }
        }}
        placeholder={placeholder}
      />
    </span>
  );
}
