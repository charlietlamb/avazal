import { FieldShell } from "@avazal/ui/components/form/field-shell";
import { Input } from "@avazal/ui/components/input";
import { useFieldContext } from "@avazal/ui/hooks/form-context";

interface TextFieldProps {
  autoComplete?: string;
  description?: string;
  label: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  type?: string;
}

export function TextField({
  description,
  label,
  type = "text",
  placeholder,
  autoComplete,
  onValueChange,
}: TextFieldProps) {
  const field = useFieldContext<string>();

  return (
    <FieldShell description={description} field={field} label={label}>
      {(control) => (
        <Input
          {...control}
          autoComplete={autoComplete}
          id={field.name}
          onBlur={field.handleBlur}
          onChange={(event) => {
            field.handleChange(event.target.value);
            onValueChange?.(event.target.value);
          }}
          placeholder={placeholder}
          size="lg"
          type={type}
          value={field.state.value}
        />
      )}
    </FieldShell>
  );
}
