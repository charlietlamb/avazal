import { useFieldContext } from "@avazal/ui/hooks/form/form-context";
import { Select } from "@/ledger/components/controls/select";
import type { SelectTriggerVariant } from "@/ledger/components/controls/select-trigger";

export interface SelectFieldOption<T> {
  readonly label: string;
  readonly value: T;
}

export function SelectField<T extends string | number | null>({
  options,
  placeholder,
  variant,
  className,
  "aria-label": label,
}: {
  readonly "aria-label": string;
  readonly className?: string;
  readonly options: readonly SelectFieldOption<T>[];
  readonly placeholder?: string;
  readonly variant?: SelectTriggerVariant;
}) {
  const field = useFieldContext<T>();
  return (
    <Select
      items={options}
      onValueChange={(value) => field.handleChange(value as T)}
      value={field.state.value}
    >
      <Select.Trigger
        aria-label={label}
        className={className}
        placeholder={placeholder}
        variant={variant}
      />
      <Select.Popup>
        {options.map((option) => (
          <Select.Item key={String(option.value)} value={option.value}>
            {option.label}
          </Select.Item>
        ))}
      </Select.Popup>
    </Select>
  );
}
