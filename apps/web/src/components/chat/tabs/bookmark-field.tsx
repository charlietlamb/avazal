import { cn } from "@avazal/ui/lib/utils";
import {
  FIELD,
  FIELD_INPUT,
  FIELD_LABEL,
} from "@/components/chat/channels/field-styles";

export function BookmarkField({
  autoFocus = false,
  id,
  label,
  onChange,
  placeholder,
  value,
}: {
  readonly autoFocus?: boolean;
  readonly id: string;
  readonly label: string;
  readonly onChange: (value: string) => void;
  readonly placeholder: string;
  readonly value: string;
}) {
  return (
    <label className="flex flex-col gap-1.5" htmlFor={id}>
      <span className={FIELD_LABEL}>{label}</span>
      <span className={cn(FIELD, "flex h-8 items-center px-2.5")}>
        <input
          autoComplete="off"
          autoFocus={autoFocus}
          className={FIELD_INPUT}
          id={id}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          spellCheck={false}
          value={value}
        />
      </span>
    </label>
  );
}
