import { FieldInfo } from "@avazal/ui/components/form/field-info";
import { LabelledSelect } from "@avazal/ui/components/form/labelled-select";
import { useFieldContext } from "@avazal/ui/hooks/form/form-context";
import { fieldErrorId, showsFieldError } from "@avazal/ui/lib/form/field-state";
import type { ReactNode } from "react";

interface SelectOption {
  label: ReactNode;
  value: string;
}

interface SelectFieldProps {
  label: string;
  options: SelectOption[];
  placeholder?: string;
  size?: "default" | "lg";
}

export function SelectField({
  label,
  options,
  placeholder,
  size = "lg",
}: SelectFieldProps) {
  const field = useFieldContext<string>();
  const invalid = showsFieldError(field);

  return (
    <div className="grid gap-2">
      <LabelledSelect
        aria-describedby={invalid ? fieldErrorId(field.name) : undefined}
        aria-invalid={invalid}
        id={field.name}
        label={label}
        onChange={(value) => field.handleChange(value)}
        options={options}
        placeholder={placeholder}
        size={size}
        value={field.state.value}
      />
      <FieldInfo field={field} />
    </div>
  );
}
