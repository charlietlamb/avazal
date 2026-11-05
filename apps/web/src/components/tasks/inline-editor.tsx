import type { FieldValue } from "@avazal/schema/tasks";
import { cn } from "@avazal/ui/lib/utils";
import { useState } from "react";
import { KeyHints } from "@/components/tasks/key-hints";
import {
  type InputKind,
  parseValueInput,
  sameValue,
  valueInput,
} from "@/tasks/value-input";

export function InlineEditor({
  design,
  kind,
  lane,
  onCancel,
  onSave,
  value,
  year,
}: {
  readonly design: string | undefined;
  readonly kind: InputKind;
  readonly lane: string;
  readonly onCancel: () => void;
  readonly onSave: (value: FieldValue) => void;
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
    <span
      className={cn(
        lane,
        "relative inset-ring inset-ring-ring",
        invalid && "inset-ring-destructive/60"
      )}
      data-design={design}
    >
      <input
        aria-invalid={invalid}
        autoFocus
        className="h-full w-full min-w-0 bg-transparent text-ink text-label leading-4.5 outline-none"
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
      />
      <KeyHints className="absolute top-full right-3 z-10 mt-2" save="Save" />
    </span>
  );
}
