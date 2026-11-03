import { cn } from "@avazal/ui/lib/utils";
import type { AppSelect } from "@/chat/app-content/app-content";
import { Caret } from "@/components/chat/controls/select-caret";
import { Chip } from "@/components/chat/controls/select-chip";
import { OptionLabel } from "@/components/chat/controls/select-option-label";
import { VALUE } from "@/components/chat/controls/select-styles";

export function SelectFace({
  labels,
  select,
  selected,
}: {
  readonly labels: ReadonlyMap<string, string>;
  readonly select: AppSelect;
  readonly selected: readonly string[];
}) {
  const placeholder = (
    <span className={cn(VALUE, "text-ink-subtle")}>
      {select.placeholder ?? "Select an option"}
    </span>
  );
  if (select.multi) {
    return (
      <>
        {selected.map((value) => (
          <Chip key={value}>{labels.get(value) ?? value}</Chip>
        ))}
        {placeholder}
        <Caret />
      </>
    );
  }
  const [value] = selected;
  return (
    <>
      {value === undefined ? (
        placeholder
      ) : (
        <OptionLabel
          label={labels.get(value) ?? value}
          select={select}
          value={value}
        />
      )}
      <Caret />
    </>
  );
}
