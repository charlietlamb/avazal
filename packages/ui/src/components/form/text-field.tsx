import { FieldShell } from "@avazal/ui/components/form/field-shell";
import { Input } from "@avazal/ui/components/inputs/input";
import { useFieldContext } from "@avazal/ui/hooks/form/form-context";
import type { ReactNode } from "react";

interface TextFieldProps {
  autoComplete?: string;
  description?: ReactNode;
  label: string;
  maxLength?: number;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  size?: "default" | "lg";
  type?: string;
}

export function TextField({
  description,
  label,
  type = "text",
  placeholder,
  autoComplete,
  maxLength,
  onValueChange,
  size = "lg",
}: TextFieldProps) {
  const field = useFieldContext<string>();

  return (
    <FieldShell description={description} field={field} label={label}>
      {(control) => (
        <Input
          {...control}
          autoComplete={autoComplete}
          id={field.name}
          maxLength={maxLength}
          onBlur={field.handleBlur}
          onChange={(event) => {
            field.handleChange(event.target.value);
            onValueChange?.(event.target.value);
          }}
          placeholder={placeholder}
          size={size}
          type={type}
          value={field.state.value}
        />
      )}
    </FieldShell>
  );
}
