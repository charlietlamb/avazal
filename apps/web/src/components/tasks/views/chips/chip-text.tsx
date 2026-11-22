import type { TaskField } from "@avazal/schema/tasks/tasks";
import { cn } from "@avazal/ui/lib/utils";
import { PART } from "@/components/tasks/views/chips/chip-part";

export function ChipText({
  field,
  onChange,
  text,
}: {
  readonly field: TaskField;
  readonly onChange: (text: string) => void;
  readonly text: string;
}) {
  return (
    <input
      aria-label={`${field.name} contains`}
      autoFocus={text === ""}
      className={cn(
        PART,
        "field-sizing-content min-w-12 max-w-56 bg-transparent px-2 font-medium text-ink placeholder:font-normal placeholder:text-ink-faint focus-visible:inset-ring-0"
      )}
      onChange={(event) => onChange(event.currentTarget.value)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === "Escape") {
          event.currentTarget.blur();
        }
      }}
      placeholder="Type…"
      value={text}
    />
  );
}
