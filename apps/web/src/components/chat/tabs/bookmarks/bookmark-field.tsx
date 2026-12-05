import { Input } from "@avazal/ui/components/inputs/input";
import { cn } from "@avazal/ui/lib/utils";
import { FIELD, FIELD_LABEL } from "@/components/chat/field-styles";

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
        <Input
          autoComplete="off"
          autoFocus={autoFocus}
          className="leading-4"
          id={id}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          spellCheck={false}
          value={value}
          variant="inline"
        />
      </span>
    </label>
  );
}
